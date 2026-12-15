import { t } from './i18n/index.js';
import { readProfile, writeProfile } from './company.js';

/*
 * v012 minimal setup flow. Nothing is required to start a quote.
 * The first time the user taps Share or Send while the business name or phone is empty,
 * a small card asks only for business name and phone.
 * Gentle rule:
 *  - once a business name and a phone are both saved, the card never shows;
 *  - after "Skip for now", that job is not asked again in this session;
 *  - each job is asked at most once per page session, and only while a field is still empty.
 */
const skippedJobs = new Set();
const askedJobs = new Set();
/* Stable per job: an unsaved job keeps its key after it is saved and gets an id. */
let draftSeq = 0;
const jobKey = (job) => {
  if (!job || typeof job !== 'object') return 'new';
  if (!job.__setupKey) {
    try { Object.defineProperty(job, '__setupKey', { value: job.jobId || ('draft-' + (++draftSeq)), enumerable: false, writable: true, configurable: true }); }
    catch (e) { return job.jobId || 'new'; }
  }
  return job.__setupKey;
};

export function businessIncomplete(p = readProfile()) {
  return !((p.legalName || p.brand || '').trim() && (p.phone || '').trim());
}

export function shouldAskSetup(job) {
  if (!businessIncomplete()) return false;
  const key = jobKey(job);
  if (skippedJobs.has(key)) return false;
  if (askedJobs.has(key)) return false;
  return true;
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function card() {
  let el = document.getElementById('setupCard');
  if (!el) {
    el = document.createElement('div');
    el.id = 'setupCard';
    el.className = 'setup-card-layer';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'setupTitle');
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

/** Shows the card if due, then calls done() so the original Share/Send continues. */
export function maybeAskSetup(job, done) {
  if (!shouldAskSetup(job)) { done(); return; }
  const key = jobKey(job);
  askedJobs.add(key);
  const p = readProfile();
  const el = card();
  el.innerHTML = '<div class="setup-card">'
    + '<h2 id="setupTitle">' + esc(t('setup.title')) + '</h2>'
    + '<p class="setup-help">' + esc(t('setup.help')) + '</p>'
    + '<label for="setupName">' + esc(t('profile.legalName')) + '</label>'
    + '<input id="setupName" type="text" autocomplete="organization" value="' + esc(p.legalName || p.brand) + '">'
    + '<label for="setupPhone">' + esc(t('profile.phone')) + '</label>'
    + '<input id="setupPhone" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(p.phone) + '">'
    + '<div class="setup-actions"><button type="button" id="setupSave" class="primary">' + esc(t('setup.save')) + '</button>'
    + '<button type="button" id="setupSkip">' + esc(t('setup.skip')) + '</button></div></div>';
  el.hidden = false;
  const finish = () => {
    el.hidden = true;
    el.innerHTML = '';
    if (window.__sitebidRefreshProfileButton) window.__sitebidRefreshProfileButton();
    done();
  };
  el.querySelector('#setupSave').onclick = () => {
    const next = Object.assign({}, readProfile());
    const name = el.querySelector('#setupName').value.trim();
    const phone = el.querySelector('#setupPhone').value.trim();
    if (name) next.legalName = name;
    if (phone) next.phone = phone;
    writeProfile(next);
    import('./chrome.js').then((m) => m.fillCompanyChrome()).catch(() => {});
    finish();
  };
  el.querySelector('#setupSkip').onclick = () => { skippedJobs.add(key); finish(); };
  el.querySelector('#setupName').focus();
}

export function _resetSetupMemory() { skippedJobs.clear(); askedJobs.clear(); }
if (typeof window !== 'undefined') window.__sitebidMaybeAskSetup = maybeAskSetup;

/* v012: on the first invoice with no profile phone, a non-blocking one-line reminder that links to the profile. */
const REMINDER_KEY = 'sitebid-invoice-phone-reminder';
function reminderState() {
  try { return JSON.parse(localStorage.getItem(REMINDER_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function invoiceReminder() {
  const list = document.getElementById('payList');
  const existing = document.getElementById('invoiceProfileReminder');
  const job = window.__sitebidState ? window.__sitebidState() : null;
  const count = job && job.project && Array.isArray(job.project.payments) ? job.project.payments.length : 0;
  const phone = (readProfile().phone || '').trim();
  if (!list || !count || phone) { if (existing) existing.remove(); return; }
  const key = (job && job.jobId) || 'new';
  const seen = reminderState();
  if (seen.job && seen.job !== key) { if (existing) existing.remove(); return; }
  if (!seen.job) { try { localStorage.setItem(REMINDER_KEY, JSON.stringify({ job: key })); } catch (e) { /* ignore */ } }
  if (existing) {
    const link = existing.querySelector('button');
    if (link) link.textContent = t('invoice.profileReminder');
    return;
  }
  const line = document.createElement('p');
  line.id = 'invoiceProfileReminder';
  line.className = 'invoice-profile-reminder';
  line.setAttribute('role', 'status');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'invoice-profile-link';
  btn.textContent = t('invoice.profileReminder');
  btn.onclick = () => { if (window.__sitebidOpenProfile) window.__sitebidOpenProfile(); };
  line.appendChild(btn);
  list.parentNode.insertBefore(line, list);
}
function watchInvoices() {
  const main = document.getElementById('mainArea');
  if (!main) return;
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; invoiceReminder(); }, 0);
  }).observe(main, { childList: true, subtree: true });
  invoiceReminder();
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchInvoices);
  else watchInvoices();
}
