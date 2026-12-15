import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../src/data/catalog.js';
import { projectTotals } from '../src/pricing.js';

const locked = JSON.parse(readFileSync(new URL('./v007-prices.json', import.meta.url), 'utf8'));

function items() {
  const byId = new Map();
  for (const room of Object.values(CATALOG)) {
    for (const group of room.groups) {
      for (const item of group.items) byId.set(item.id, item);
    }
  }
  return byId;
}

test('every v007 item price is unchanged', () => {
  const current = items();
  const drifted = [];
  for (const [id, [cost, sub, material]] of Object.entries(locked)) {
    const item = current.get(id);
    if (!item || item.cost !== cost || item.sub !== sub || (item.material ? 1 : 0) !== material) {
      drifted.push(id);
    }
  }
  assert.equal(Object.keys(locked).length, 570);
  assert.deepEqual(drifted, []);
});

test('above-market v007 lines stay at the book price Freddy approved', () => {
  const current = items();
  const book = {
    'k-shiplap-install': 28.89,
    'k-gas-line': 104.44,
    'k-insulation-249': 12.22,
    'k-insulation-500': 10.56,
    'k-new-circuit': 684.44,
    'k-floor-tile-standard-install': 19.98,
    'k-floor-tile-material': 9,
    'k-baseboards': 11.11,
    'k-crown-molding': 11.11,
    'k-drywall-100': 20,
    'b-drywall-100': 20,
    'b-drywall-over200': 11.11,
    'c-drywall-repair': 20,
    'k-front-door': 1400,
    'k-front-door-material': 5000,
  };
  for (const [id, cost] of Object.entries(book)) {
    assert.equal(current.get(id).cost, cost, id);
    assert.equal(current.get(id).cost, locked[id][0], id);
  }
  assert.equal(book['k-front-door'] + book['k-front-door-material'], 6400);
});

test('the legacy two-room sample is still $9,714.60', () => {
  const state = {
    commissionPct: 10,
    discount: { type: 'percent', value: 10 },
    projectRooms: [
      { instanceId: 'k1', baseType: 'kitchen', qty: { 'k1::k-design-fee': 1 }, priceOverride: {}, subOverride: {}, custom: [] },
      { instanceId: 'b1', baseType: 'bathroom', qty: { 'b1::b-design-powder': 1, 'b1::b-structural-plans': 1 }, priceOverride: {}, subOverride: {}, custom: [] },
    ],
  };
  const totals = projectTotals(state, CATALOG);
  assert.equal(Math.round(totals.grand * 100) / 100, 9714.6);
  assert.equal(totals.tax, 0);
  assert.equal(totals.amountDue, totals.grand);
});
