import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/data/catalog.js';
import { projectTotals, solvePriceFactor, getEffectivePrice, commissionFactor } from '../src/pricing.js';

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

test('two rooms match list-price math at 10% commission', () => {
  const state = job([
    room('k1', 'kitchen', { 'k-design-fee': 1 }),
    room('b1', 'bathroom', { 'b-design-powder': 1, 'b-structural-plans': 1 }),
  ], { discount: { type: 'percent', value: 10 } });
  const t = projectTotals(state, CATALOG);
  assert.equal(t.labor, 3600 + 1194);
  assert.equal(t.material, 6000);
  assert.equal(t.subCost, 3000 + 995);
  assert.equal(t.subtotal, 4794 + 6000);
  assert.equal(Math.round(t.discountAmount * 100) / 100, Math.round(10794 * 0.1 * 100) / 100);
  assert.equal(Math.round(t.grand * 100) / 100, Math.round((10794 - 1079.4) * 100) / 100);
  assert.equal(Math.round(t.commission * 100) / 100, Math.round(4794 * 0.1 * 100) / 100);
  const profit = 4794 - 3995 - 479.4 - 1079.4;
  assert.equal(Math.round(t.profit * 100) / 100, Math.round(profit * 100) / 100);
});

test('commission above 10% scales labor only', () => {
  const state = job([room('k1', 'kitchen', { 'k-design-fee': 1 })], { commissionPct: 15 });
  const factor = commissionFactor(state);
  assert.ok(Math.abs(factor - (0.9 / 0.85)) < 1e-12);
  const inst = state.projectRooms[0];
  const it = CATALOG.kitchen.groups.flatMap((g) => g.items).find((i) => i.id === 'k-design-fee');
  const price = getEffectivePrice(state, inst, it, 'k1::k-design-fee', 1);
  assert.equal(price, Math.round(3600 * factor * 100) / 100);
  const t = projectTotals(state, CATALOG);
  assert.equal(t.material, 0);
  assert.equal(t.labor, price);
});

test('profit target solves a price factor and hits the margin before discount', () => {
  const state = job([
    room('k1', 'kitchen', { 'k-design-fee': 1 }),
    room('b1', 'bathroom', { 'b-design-powder': 1 }),
  ]);
  const f = solvePriceFactor(state, CATALOG, 40);
  assert.ok(f > 0);
  state.profitPct = 40;
  state.priceFactor = Math.round(f * 1e6) / 1e6;
  const t = projectTotals(state, CATALOG);
  const pct = (t.labor - t.subCost - t.commission) / t.labor * 100;
  assert.ok(Math.abs(pct - 40) < 0.15, String(pct));
});

test('material allowances are not marked up', () => {
  const state = job([room('b1', 'bathroom', { 'b-structural-plans': 2 })]);
  const t = projectTotals(state, CATALOG);
  assert.equal(t.material, 12000);
  assert.equal(t.labor, 0);
  assert.equal(t.subCost, 0);
  assert.equal(t.commission, 0);
});
