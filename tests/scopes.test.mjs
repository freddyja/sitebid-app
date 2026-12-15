import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPES } from '../src/data/scopes/registry.js';
import { phrases as enPhrases } from '../src/i18n/en.js';
import { phrases as esPhrases } from '../src/i18n/es.js';
import { phrases as ptPhrases } from '../src/i18n/pt.js';
import { es as esScope, pt as ptScope } from '../src/i18n/scope-phrases.js';

const esAll = Object.assign({}, esScope, esPhrases);
const ptAll = Object.assign({}, ptScope, ptPhrases);

function stringsFor(scope) {
  const out = [];
  const add = (value) => { if (typeof value === 'string' && value.trim()) out.push(value); };
  add(scope.tile.name);
  add(scope.tile.sub);
  add(scope.catalog.label);
  add(scope.catalog.title);
  add(scope.catalog.sub);
  if (!scope.catalog.priceNoteInternal) add(scope.catalog.priceNote);
  for (const group of scope.catalog.groups || []) {
    add(group.name);
    for (const item of group.items || []) add(item.name);
  }
  for (const starter of scope.catalog.starters || []) add(starter.name);
  for (const step of scope.wizard || []) {
    add(step.prompt);
    for (const option of step.options || []) add(option.label);
    for (const row of step.rows || []) add(row.label);
  }
  return out;
}

test('every scope has English, Spanish, and Portuguese labels, and every item has a cost and sub', () => {
  const missing = [];
  for (const scope of SCOPES) {
    for (const text of stringsFor(scope)) {
      if (!esAll[text]) missing.push(`es ${scope.tile.key}: ${text}`);
      if (!ptAll[text]) missing.push(`pt ${scope.tile.key}: ${text}`);
      if (!(text in enPhrases) && ptAll[text] === text && esAll[text] !== text) missing.push(`pt ${scope.tile.key}: ${text}`);
    }
    for (const group of scope.catalog.groups || []) {
      for (const item of group.items || []) {
        assert.equal(typeof item.cost, 'number', item.id);
        assert.equal(typeof item.sub, 'number', item.id);
        assert.equal(Number.isFinite(item.cost), true, item.id);
        assert.equal(Number.isFinite(item.sub), true, item.id);
      }
    }
  }
  assert.deepEqual(missing, []);
});
