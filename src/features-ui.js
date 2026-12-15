import { t, getLang } from './i18n/index.js';
import { storageGet, storageSet } from './storage.js';
import { buildBackup, planRestore, applyRestore } from './backup.js';
import { updateAvailable } from './updates.js';
import { fitSize, PHOTO_DB, PHOTO_STORE } from './photos.js';
import { sendPlan, mailtoLink, smsLink, mailBody } from './send-client.js';
import { markSent, undoSent, formatSentAt } from './sent.js';
import { maybeAskSetup } from './setup-flow.js';
import { SHARE_URL } from './pwa-actions.js';
import { cloudSyncReady } from './cloud-sync.js';
import { formatUsd } from './pricing.js';

const SETTINGS_KEY = 'sitebid-settings';

function state() { return window.__sitebidState ? window.__sitebidState() : null; }
function rerender() { if (window.__sitebidRerender) window.__sitebidRerender(); }

function openSheet(title, html) {
  const root = document.getElementById('featureSheet');
  document.getElementById('featureTitle').textContent = title;
  document.getElementById('featureBody').innerHTML = html;
  root.hidden = false;
  const close = document.getElementById('featureClose');
  close.onclick = () => { root.hidden = true; };
  close.focus();
}

function readSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); }
  catch (e) { return {}; }
}
function writeSettings(patch) {
  const next = Object.assign(readSettings(), patch);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  const job = state();
  if (job) {
    if (patch.taxRate != null) job.taxRate = patch.taxRate;
    if (patch.taxMode) job.taxMode = patch.taxMode;
    rerender();
  }
}

function photoDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTO_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function photoPut(record) {
  const db = await photoDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function photoAll() {
  const db = await photoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readonly');
    const req = tx.objectStore(PHOTO_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function photoDelete(id) {
  const db = await photoDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function compressFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = fitSize(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      canvas.getContext('2d').drawImage(img, 0, 0, size.width, size.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('photo')); };
    img.src = url;
  });
}

async function loadJobs() {
  // No job has ever been saved: quote-index does not exist yet. Back up an empty, valid file.
  const indexRes = await storageGet('quote-index').catch(() => null);
  let index = [];
  try { index = indexRes ? JSON.parse(indexRes.value) || [] : []; } catch (e) { index = []; }
  if (!Array.isArray(index)) index = [];
  const jobs = [];
  for (const row of index) {
    const res = await storageGet(row.id);
    if (!res) continue;
    jobs.push({ id: row.id, savedAt: row.savedAt, data: JSON.parse(res.value) });
  }
  let priceBook = null;
  try { const book = await storageGet('price-book'); priceBook = book ? JSON.parse(book.value) : null; } catch (e) { priceBook = null; }
  return { index, jobs, priceBook };
}

async function saveJobs(jobs) {
  const index = jobs.map((job) => ({
    id: job.id,
    name: (job.data.client && job.data.client.name) || job.id,
    address: (job.data.client && job.data.client.address) || '',
    total: 0,
    status: job.data.jobStatus || 'Draft',
    savedAt: job.savedAt || new Date().toISOString(),
  }));
  for (const job of jobs) await storageSet(job.id, JSON.stringify(job.data));
  await storageSet('quote-index', JSON.stringify(index));
}

let pendingPhoto = null;

export function bindFeatures() {
  if (typeof document === 'undefined') return;
  const saved = readSettings();
  const rate = document.getElementById('taxRate');
  const mode = document.getElementById('taxMode');
  if (rate) rate.value = saved.taxRate != null ? saved.taxRate : 0;
  if (mode && saved.taxMode) mode.value = saved.taxMode;
  const applyTax = () => writeSettings({ taxRate: parseFloat(rate.value) || 0, taxMode: mode.value });
  if (rate) rate.addEventListener('change', applyTax);
  if (mode) mode.addEventListener('change', applyTax);

  const backupBtn = document.getElementById('btnBackup');
  if (backupBtn) backupBtn.onclick = async () => {
    const loaded = await loadJobs();
    const photos = await photoAll().catch(() => []);
    const file = buildBackup({ jobs: loaded.jobs, priceBook: loaded.priceBook, settings: readSettings(), photos });
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    const name = 'sitebid-backup.json';
    const shareFile = new File([blob], name, { type: 'application/json' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [shareFile] })) {
      await navigator.share({ files: [shareFile], title: 'SiteBid' });
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  };

  const restoreBtn = document.getElementById('btnRestore');
  const restoreFile = document.getElementById('restoreFile');
  if (restoreBtn && restoreFile) {
    restoreBtn.onclick = () => restoreFile.click();
    restoreFile.onchange = async () => {
      const file = restoreFile.files && restoreFile.files[0];
      if (!file) return;
      const backup = JSON.parse(await file.text());
      const loaded = await loadJobs();
      const plan = planRestore(loaded.jobs, backup);
      const decisions = {};
      const rows = plan.conflicts.map((conflict) => {
        decisions[conflict.id] = conflict.newer;
        return `<fieldset class="restore-choice"><legend>${conflict.name}</legend>
          <p>${t('backup.newer')}: ${conflict.newer === 'incoming' ? t('backup.useBackup') : t('backup.keepCurrent')}</p>
          <button type="button" data-keep="${conflict.id}">${t('backup.keepCurrent')}</button>
          <button type="button" data-use="${conflict.id}">${t('backup.useBackup')}</button>
        </fieldset>`;
      }).join('') || `<p>${plan.add.length}</p>`;
      openSheet(t('backup.title'), rows + `<button type="button" id="restoreApply">${t('backup.restore')}</button>`);
      document.getElementById('featureBody').onclick = (event) => {
        const keep = event.target.getAttribute && event.target.getAttribute('data-keep');
        const use = event.target.getAttribute && event.target.getAttribute('data-use');
        if (keep) decisions[keep] = 'current';
        if (use) decisions[use] = 'incoming';
      };
      document.getElementById('restoreApply').onclick = async () => {
        const merged = applyRestore(loaded.jobs, plan, decisions);
        await saveJobs(merged);
        if (backup.priceBook) await storageSet('price-book', JSON.stringify(backup.priceBook));
        if (backup.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(backup.settings));
        for (const photo of backup.photos || []) await photoPut(photo);
        document.getElementById('featureSheet').hidden = true;
        location.reload();
      };
    };
  }

  photoAll().then((all) => { window.__sitebidPhotoCache = all; }).catch(() => {});
  window.__sitebidAddPhoto = (jobId, lineKey) => {
    pendingPhoto = { jobId, lineKey: lineKey || '' };
    document.getElementById('photoInput').click();
  };
  const photoInput = document.getElementById('photoInput');
  const jobPhoto = document.getElementById('btnJobPhoto');
  if (jobPhoto) jobPhoto.onclick = () => window.__sitebidAddPhoto((state() && state().jobId) || 'draft', '');
  if (photoInput) photoInput.onchange = async () => {
    const file = photoInput.files && photoInput.files[0];
    // Clear the input so picking the same file again fires change.
    photoInput.value = '';
    if (!file || !pendingPhoto) return;
    const dataUrl = await compressFile(file);
    const caption = window.prompt(t('photo.caption'), '') || '';
    const record = { id: 'ph-' + Date.now(), jobId: pendingPhoto.jobId, lineKey: pendingPhoto.lineKey, caption, createdAt: new Date().toISOString(), dataUrl };
    await photoPut(record);
    window.__sitebidPhotoCache = await photoAll();
    openSheet(t('photo.job'), `<img alt="${caption}" src="${dataUrl}" style="max-width:100%"><p>${caption}</p><button type="button" id="photoDel">${t('photo.delete')}</button>`);
    document.getElementById('photoDel').onclick = async () => {
      if (!window.confirm(t('photo.confirm'))) return;
      await photoDelete(record.id);
      window.__sitebidPhotoCache = await photoAll();
      document.getElementById('featureSheet').hidden = true;
    };
  };

  /* v014: signature capture, the Sign button and the Revise-for-signed-jobs flow are removed. Quotes stay unsigned. */

  /* v011: Mark as sent. Only this button stamps sentAt. */
  const sentText = (job) => t('sent.state').replace('{when}', formatSentAt(job.sentAt, getLang()));
  function sentControlsHtml(job) {
    if (job && job.sentAt) {
      return `<div class="sent-controls" id="sentControls"><p class="sent-state" id="sentState" role="status">${sentText(job)}</p>`
        + `<button type="button" id="sentUndo" class="sent-undo">${t('sent.undo')}</button></div>`;
    }
    return `<div class="sent-controls" id="sentControls"><button type="button" id="btnMarkSent" class="mark-sent">${t('sent.mark')}</button></div>`;
  }
  async function persistJob() {
    // Saves the job even when it has never been saved, which gives it an id, so the stamp is not lost.
    if (window.__sitebidSave) await window.__sitebidSave(true);
  }
  function bindSentControls(job) {
    const box = document.getElementById('sentControls');
    if (!box || !job) return;
    const mark = document.getElementById('btnMarkSent');
    if (mark) mark.onclick = async () => {
      markSent(job);
      await persistJob();
      box.outerHTML = sentControlsHtml(job);
      bindSentControls(job);
      rerender();
    };
    const undo = document.getElementById('sentUndo');
    if (undo) undo.onclick = async () => {
      undoSent(job);
      await persistJob();
      box.outerHTML = sentControlsHtml(job);
      bindSentControls(job);
      rerender();
    };
  }

  /* v012: the send sheet asks for the customer name plus only the contact for the chosen method. */
  const escAttr = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  function customerFieldsHtml(job, kind) {
    const c = (job && job.client) || {};
    const contact = kind === 'sms'
      ? `<label for="sendClientPhone">${t('send.customerPhone')}</label><input id="sendClientPhone" type="tel" inputmode="tel" autocomplete="tel" value="${escAttr(c.phone)}">`
      : `<label for="sendClientEmail">${t('send.customerEmail')}</label><input id="sendClientEmail" type="email" inputmode="email" autocomplete="email" value="${escAttr(c.email)}">`;
    return `<div class="send-customer" id="sendCustomer"><label for="sendClientName">${t('send.customerName')}</label><input id="sendClientName" type="text" autocomplete="name" value="${escAttr(c.name)}">${contact}</div>`;
  }
  async function storeCustomerFields(job, kind) {
    if (!job) return;
    if (!job.client) job.client = {};
    const n = document.getElementById('sendClientName');
    const e = document.getElementById('sendClientEmail');
    const ph = document.getElementById('sendClientPhone');
    if (n) job.client.name = n.value.trim();
    if (kind !== 'sms' && e) job.client.email = e.value.trim();
    if (kind === 'sms' && ph) job.client.phone = ph.value.trim();
    if (window.__sitebidHydrate) window.__sitebidHydrate();
    if (window.__sitebidSave) await window.__sitebidSave(true);
  }
  const send = (kind) => {
    const job = state();
    const totals = window.__sitebidTotals ? window.__sitebidTotals() : { amountDue: 0, grand: 0 };
    const total = formatUsd(totals.amountDue != null ? totals.amountDue : totals.grand);
    const title = t('send.subject');
    const body = mailBody({ title, total, link: SHARE_URL });
    const html = window.__sitebidProposalHtml ? window.__sitebidProposalHtml() : `<!doctype html><title>${title}</title><p>${title}</p><p>${total}</p>`;
    const file = new File([html], 'sitebid-estimate.html', { type: 'text/html' });
    const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const email = job && job.client && job.client.email;
    const phone = job && job.client && job.client.phone;
    let plan = kind === 'sms' ? 'sms' : sendPlan({ canShareFiles, email, phone });
    openSheet(t('send.title'), `<p>${title}</p><p>${total}</p>
      ${customerFieldsHtml(job, kind)}
      <button type="button" id="sendGo">${kind === 'sms' ? t('send.text') : t('send.email')}</button>
      ${sentControlsHtml(job)}`);
    bindSentControls(job);
    document.getElementById('sendGo').onclick = async () => {
      await storeCustomerFields(job, kind);
      const email = job && job.client && job.client.email;
      const phone = job && job.client && job.client.phone;
      const plan = kind === 'sms' ? 'sms' : sendPlan({ canShareFiles, email, phone });
      if (plan === 'share' && kind !== 'sms') { await navigator.share({ files: [file], title, text: body }); return; }
      const blobUrl = URL.createObjectURL(file);
      const a = document.createElement('a'); a.href = blobUrl; a.download = file.name; a.click();
      if (kind === 'sms') location.href = smsLink({ phone, body });
      else if (email) location.href = mailtoLink({ email, subject: title, body });
    };
  };
  const emailBtn = document.getElementById('btnEmail');
  const textBtn = document.getElementById('btnText');
  if (emailBtn) emailBtn.onclick = () => maybeAskSetup(state(), () => send('email'));
  if (textBtn) textBtn.onclick = () => maybeAskSetup(state(), () => send('sms'));
  window.__sitebidSendDoc = (html, filename, kind) => {
    const job = state();
    const title = filename || t('send.subject');
    const body = mailBody({ title, total: '', link: SHARE_URL });
    const file = new File([html], filename + '.html', { type: 'text/html' });
    const email = job && job.client && job.client.email;
    const phone = job && job.client && job.client.phone;
    openSheet(t('send.title'), `<p>${title}</p><button type="button" id="sendGo">${kind === 'sms' ? t('send.text') : t('send.email')}</button>
      ${sentControlsHtml(job)}`);
    bindSentControls(job);
    document.getElementById('sendGo').onclick = async () => {
      const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      if (canShareFiles && kind !== 'sms') { await navigator.share({ files: [file], title, text: body }); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
      if (kind === 'sms') location.href = smsLink({ phone, body });
      else if (email) location.href = mailtoLink({ email, subject: title, body });
    };
  };

  const banner = document.getElementById('updateBanner');
  const runningSha = typeof __SITEBID_SHA__ === 'string' ? __SITEBID_SHA__ : '';
  async function checkUpdates(showNone) {
    try {
      const res = await fetch('./version.json', { cache: 'no-store' });
      if (!res.ok) return;
      const remote = await res.json();
      if (updateAvailable(runningSha, remote)) banner.hidden = false;
      else if (showNone) window.alert(t('update.none') + '\n' + t('update.current') + ' ' + (remote.sha7 || ''));
    } catch (e) { /* offline */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdates(false); });
  window.addEventListener('focus', () => checkUpdates(false));
  checkUpdates(false);
  const checkBtn = document.getElementById('btnCheckUpdate');
  if (checkBtn) checkBtn.onclick = () => checkUpdates(true);
  const updateNow = document.getElementById('btnUpdateNow');
  if (updateNow) updateNow.onclick = async () => {
    if (window.__sitebidSave) await window.__sitebidSave();
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg && reg.waiting) reg.waiting.postMessage('skip-waiting');
    location.reload();
  };
  void cloudSyncReady();
}

window.__sitebidAddPhoto = window.__sitebidAddPhoto || function () {};
