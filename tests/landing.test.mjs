import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/data/catalog.js';
import { WIZARDS } from '../src/data/wizards.js';
import * as Q from '../src/data/questions.js';
const { PROJECT_TYPES, LANDING_SECTIONS, sectionRows } = Q;
import { loadedTypes, REGISTERED_KEYS } from '../src/data/scopes/registry.js';
import { roomTotalFor } from '../src/pricing.js';
import { ui as enUi } from '../src/i18n/en.js';
import { ui as esUi, phrases as esPhrases } from '../src/i18n/es.js';
import { phrases as enPhrases } from '../src/i18n/en.js';

const DRYWALL_GROUPS = [
  'Demo & Prep',
  'Hang & Finish — Walls',
  'Ceilings',
  'Repairs & Patches',
  'Texture & Finish Level',
  'Trim & Extras',
];

test('landing sections keep every loaded type once and hide the rest', () => {
  const listed = LANDING_SECTIONS.flatMap((section) => sectionRows(section).flatMap((row) => row.types));
  assert.equal(new Set(listed).size, listed.length);
  for (const key of REGISTERED_KEYS) assert.equal(listed.includes(key), true, key);
  assert.deepEqual(LANDING_SECTIONS.map((section) => section.key), [
    'kitchens', 'bathrooms', 'closets', 'systems', 'features', 'other',
  ]);
  const systems = LANDING_SECTIONS.find((section) => section.key === 'systems');
  assert.deepEqual(systems.groups.map((row) => row.key), ['interior', 'exterior']);
  assert.deepEqual(loadedTypes(systems.groups[0].types), ['electrical', 'plumbing', 'hvac', 'drywall', 'insulation', 'flooring', 'painting', 'trim']);
  assert.deepEqual(loadedTypes(systems.groups[1].types), ['roofing', 'siding', 'windows', 'exteriordoors', 'gutters', 'exteriorpaint']);
  const other = LANDING_SECTIONS.find((section) => section.key === 'other');
  assert.deepEqual(loadedTypes(other.groups[0].types), other.groups[0].types);
  const features = LANDING_SECTIONS.find((section) => section.key === 'features');
  assert.deepEqual(loadedTypes(features.groups[1].types), features.groups[1].types);
  assert.equal(Q.PHONE_TILE_LIMIT, undefined, 'v013: no partial Show all lists');
  assert.equal(PROJECT_TYPES.length, REGISTERED_KEYS.size);
});

test('drywall is a priced scope and omits the unpriced prep line', () => {
  const room = CATALOG.drywall;
  assert.equal(room.customOnly, undefined);
  assert.deepEqual(room.groups.map((group) => group.name), DRYWALL_GROUPS);
  const items = room.groups.flatMap((group) => group.items);
  assert.equal(items.some((item) => /home prep/i.test(item.name)), false);
  const ids = new Set();
  for (const item of items) {
    assert.match(item.id, /^dw-/);
    assert.equal(ids.has(item.id), false);
    ids.add(item.id);
    assert.equal(Math.round(item.cost * 0.45 * 100) / 100, item.sub);
  }
  assert.equal(items.find((item) => item.id === 'dw-wall-l4').cost, 4.58);
  assert.equal(items.find((item) => item.id === 'dw-ceiling-l4').cost, 5.50);
  assert.equal(WIZARDS.drywall.length, 14);
  assert.deepEqual(WIZARDS.drywall.map((step) => step.type).filter((type, i, all) => all.indexOf(type) === i).sort(), ['choice', 'tally']);
});

test('a typical 12x12 new-hang room prices at the researched client total', () => {
  const qty = { 'dw1::dw-wall-l4': 384, 'dw1::dw-ceiling-l4': 144 };
  const state = {
    commissionPct: 10,
    discount: { type: 'percent', value: 0 },
    projectRooms: [{ instanceId: 'dw1', baseType: 'drywall', qty, priceOverride: {}, subOverride: {}, custom: [] }],
  };
  const room = roomTotalFor(state, CATALOG, state.projectRooms[0]);
  assert.equal(Math.round(room.grand * 100) / 100, 2550.72);
  assert.equal(Math.round((384 * 4.58 + 144 * 5.50) * 100) / 100, 2550.72);
});

test('Spanish has every English interface and phrase key', () => {
  assert.deepEqual(Object.keys(enUi).sort(), Object.keys(esUi).sort());
  assert.deepEqual(Object.keys(enPhrases).sort(), Object.keys(esPhrases).sort());
  assert.equal(esPhrases.Drywall, 'Tablaroca');
  assert.equal(esPhrases['Which upgrades apply? Set quantities.'], '¿Qué mejoras aplican? Indique las cantidades.');
  assert.equal(esPhrases['Full name'], 'Nombre completo');
  for (const key of ['pick.title', 'pick.intro', 'inv.create', 'inv.print', 'addRoom']) {
    assert.notEqual(enUi[key], esUi[key]);
  }
});
