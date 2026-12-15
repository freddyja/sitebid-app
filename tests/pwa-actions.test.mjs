import test from 'node:test';
import assert from 'node:assert/strict';
import { ui as enUi } from '../src/i18n/en.js';
import { ui as esUi } from '../src/i18n/es.js';
import { setLang, t } from '../src/i18n/index.js';
import {
  SHARE_URL,
  shouldShowInstallButton,
  isIosSafari,
  shouldShowIosGuide,
  buildShare,
  deliverShare,
} from '../src/pwa-actions.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.35 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.122 Mobile Safari/537.36';

test('install button waits for the browser prompt and hides once installed or standalone', () => {
  assert.equal(shouldShowInstallButton({ promptReady: false, installed: false, standalone: false }), false);
  assert.equal(shouldShowInstallButton({ promptReady: true, installed: false, standalone: false }), true);
  assert.equal(shouldShowInstallButton({ promptReady: true, installed: true, standalone: false }), false);
  assert.equal(shouldShowInstallButton({ promptReady: true, installed: false, displayModeStandalone: true }), false);
  assert.equal(shouldShowInstallButton({ promptReady: true, installed: false, navigatorStandalone: true }), false);
});

test('iOS guide is Safari on iPhone and iPad, including iPadOS as a Mac with touch', () => {
  assert.equal(isIosSafari({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 }), true);
  assert.equal(shouldShowIosGuide({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 }), true);
  assert.equal(shouldShowIosGuide({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5, navigatorStandalone: true }), false);
  assert.equal(isIosSafari({ userAgent: IPAD_MAC, platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isIosSafari({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 }), false);
  assert.equal(isIosSafari({ userAgent: CHROME_IOS, platform: 'iPhone', maxTouchPoints: 5 }), false);
  assert.equal(isIosSafari({ userAgent: ANDROID, platform: 'Linux armv8l', maxTouchPoints: 5 }), false);
});

test('share payload includes the grand total and leaves margins out', () => {
  setLang('en');
  const title = t('share.title').replaceAll('{name}', 'Ada Martinez');
  const payload = buildShare({ title, total: '$9,714.60' });
  assert.equal(title, 'SiteBid estimate: Ada Martinez');
  assert.equal(payload.url, SHARE_URL);
  assert.match(payload.text, /\$9,714\.60/);
  assert.match(payload.shareData.text, /\$9,714\.60/);
  assert.equal(payload.shareData.url, SHARE_URL);
  assert.doesNotMatch(payload.text, /margin|commission|sub cost|profit/i);
  assert.doesNotMatch(payload.shareData.text, /margin|commission|sub cost|profit/i);
  setLang('es');
  const esTitle = t('share.title').replaceAll('{name}', 'Ada Martinez');
  const esPayload = buildShare({ title: esTitle, total: '$9,714.60' });
  assert.equal(esTitle, 'Estimado SiteBid: Ada Martinez');
  assert.match(esPayload.text, /\$9,714\.60/);
  assert.doesNotMatch(esPayload.text, /margin|commission|sub cost|profit/i);
  setLang('en');
});

test('share falls back to the clipboard unless the person cancelled', async () => {
  const payload = buildShare({ title: 'SiteBid estimate: Ada Martinez', total: '$9,714.60' });
  let copied = '';
  const cancelled = await deliverShare(payload, {
    share: async () => { const err = new Error('cancel'); err.name = 'AbortError'; throw err; },
    writeText: async (text) => { copied = text; },
  });
  assert.equal(cancelled.result, 'cancelled');
  assert.equal(copied, '');

  const failed = await deliverShare(payload, {
    share: async () => { throw new Error('share unavailable'); },
    writeText: async (text) => { copied = text; },
  });
  assert.equal(failed.result, 'copied');
  assert.match(copied, /\$9,714\.60/);
  assert.match(copied, /computingmadeeasy\.org\/sitebid/);
  assert.doesNotMatch(copied, /margin|commission/i);

  copied = '';
  const missing = await deliverShare(payload, {
    share: null,
    writeText: async (text) => { copied = text; },
  });
  assert.equal(missing.result, 'copied');
  assert.equal(copied, payload.text);
});

test('install, home screen, and share strings exist in English and Spanish', () => {
  const keys = ['install.button', 'ios.button', 'ios.title', 'ios.step1', 'ios.step2', 'ios.step3', 'ios.close', 'share.button', 'share.title', 'copied', 'share.copyFail'];
  for (const key of keys) {
    assert.equal(typeof enUi[key], 'string');
    assert.equal(typeof esUi[key], 'string');
    assert.notEqual(enUi[key], esUi[key]);
  }
  assert.match(esUi['ios.step1'], /Compartir/);
  assert.match(esUi['ios.step2'], /Agregar a inicio/);
  assert.equal(enUi.copied, 'Copied');
  assert.equal(esUi.copied, 'Copiado');
});
