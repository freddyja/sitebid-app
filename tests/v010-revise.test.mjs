import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';

// v014: the v010 Revise-for-signed-jobs flow is removed with signatures. These tests replace the v010 Revise tests
// and check the removal instead.
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('Revise (removed in v014): no Revise button, dialog, revision log or lock', () => {
  assert.equal(existsSync(new URL('../src/signature.js', import.meta.url)), false);
  assert.doesNotMatch(read('../index.html'), /btnRevision|rev\.button/);
  const f = read('../src/features-ui.js');
  assert.doesNotMatch(f, /revStart|revReason|revisionReasonOk|__sitebidStartRevision/);
  const rt = read('../src/runtime.js');
  assert.doesNotMatch(rt, /revisionSnapshot|finishRevision|renderRevisionStatus|migrateRevisions/);
  assert.match(rt, /await storageSet\(id, JSON\.stringify\(state\)\);/);
});

test('Revise (removed in v014): no rev., sign. or lock strings in EN, ES and PT', () => {
  for (const dict of [en, es, pt]) assert.deepEqual(Object.keys(dict).filter((k) => k.startsWith('rev.') || k.startsWith('sign.')), []);
});
