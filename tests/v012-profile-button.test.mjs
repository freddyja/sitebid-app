import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('v012: the main-screen Business profile button sits in the header, outside Project details', () => {
  const html = read('../index.html');
  const btn = html.indexOf('id="btnBusinessProfileTop"');
  const headerStart = html.indexOf('<header class="brand">');
  const headerEnd = html.indexOf('</header>');
  const details = html.indexOf('<details class="client-bar" id="clientDetails">');
  assert.ok(btn > headerStart && btn < headerEnd, 'button is inside the header');
  assert.ok(btn < details, 'button comes before the Project details dropdown');
  const detailsEnd = html.indexOf('</details>', details);
  assert.ok(!(btn > details && btn < detailsEnd), 'button is not inside Project details');
  assert.match(html, /<svg class="bp-icon"[^>]*aria-hidden="true"/);
});

test('v012: the main-screen button opens the same Business profile form, and the old entry points stay', () => {
  const ui = read('../src/profile-ui.js');
  assert.match(ui, /btn\.onclick = \(\) => \{ if \(window\.__sitebidOpenProfile\) window\.__sitebidOpenProfile\(\); else openProfile\(\); \};/);
  assert.match(ui, /window\.__sitebidOpenProfile = openProfile;/);
  assert.match(ui, /btn\.id = 'btnBusinessProfile';/);
  assert.match(read('../src/chrome.js'), /btnProfileSetup, #btnProfileEdit/);
  assert.match(ui, /profileIsEmpty\(\)/);
});

test('v012: button labels exist in EN, ES and PT', () => {
  assert.equal(en['profile.button'], 'Business profile');
  for (const dict of [en, es, pt]) for (const k of ['profile.button', 'profile.setupShort', 'profile.setup']) assert.ok(dict[k], k);
});
