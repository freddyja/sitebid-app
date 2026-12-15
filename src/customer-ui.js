import { t, getLang } from './i18n/index.js';
import { storageGet, safeGet } from './storage.js';
import { searchJobs, jobFromPast } from './history.js';
import { formatSentAt } from './sent.js';

const state = () => (window.__sitebidState ? window.__sitebidState() : null);
const rerender = () => { if (window.__sitebidRerender) window.__sitebidRerender(); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function sheet() {
  let el = document.getElementById('customerSheet');
  if (!el) {
    el = document.createElement('div');
    el.id = 'customerSheet';
    el.className = 'customer-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}
function closeSheet() { sheet().hidden = true; sheet().innerHTML = ''; }

async function loadSavedJobs() {
  let index = [];
  try { index = JSON.parse((await storageGet('quote-index')).value) || []; } catch (e) { index = []; }
  if (!Array.isArray(index)) index = [];
  const jobs = [];
  for (const entry of index) {
    if (!entry || !entry.id) continue;
    const res = await safeGet(entry.id);
    if (!res) continue;
    try { jobs.push({ id: entry.id, savedAt: entry.savedAt, data: JSON.parse(res.value) }); } catch (e) { /* skip damaged */ }
  }
  return jobs;
}

function todayStr() { return new Date().toLocaleDateString(); }

function isNewQuote(job) { return !!job && !job.jobId; }

/* ---------- customer history picker ---------- */

async function openPicker() {
  const jobs = await loadSavedJobs();
  const el = sheet();
  el.hidden = false;
  el.innerHTML = '<div class="customer-panel"><div class="customer-head"><h2 id="pastTitle">' + esc(t('past.title')) + '</h2>'
    + '<button type="button" class="customer-close" id="pastClose" aria-label="Close">✕</button></div>'
    + '<label for="pastSearch">' + esc(t('past.search')) + '</label>'
    + '<input type="search" id="pastSearch" autocomplete="off">'
    + '<label class="past-copy"><input type="checkbox" id="pastCopy"> ' + esc(t('past.copy')) + '</label>'
    + '<ul class="past-list" id="pastList" aria-labelledby="pastTitle"></ul></div>';
  el.setAttribute('aria-labelledby', 'pastTitle');
  const input = el.querySelector('#pastSearch');
  const list = el.querySelector('#pastList');
  const draw = () => {
    const found = searchJobs(jobs, input.value);
    if (!jobs.length) { list.innerHTML = '<li class="past-empty">' + esc(t('past.empty')) + '</li>'; return; }
    if (!found.length) { list.innerHTML = '<li class="past-empty">' + esc(t('past.none')) + '</li>'; return; }
    list.innerHTML = found.map((job) => {
      const c = job.data.client || {};
      return '<li><button type="button" class="past-item" data-id="' + esc(job.id) + '" aria-label="' + esc(t('past.use')) + ': ' + esc(c.name || '') + '">'
        + '<span class="past-name">' + esc(c.name || '—') + '</span>'
        + (c.phone ? '<span class="past-sub">' + esc(c.phone) + '</span>' : '')
        + (c.address ? '<span class="past-sub">' + esc(c.address) + '</span>' : '')
        + '</button></li>';
    }).join('');
    list.querySelectorAll('.past-item').forEach((btn) => {
      btn.onclick = () => {
        const picked = jobs.find((job) => job.id === btn.dataset.id);
        if (!picked) return;
        const copyLines = !!el.querySelector('#pastCopy').checked;
        const next = jobFromPast(picked, { copyLines, today: todayStr() });
        const cur = state();
        if (cur && cur.brand) next.brand = cur.brand;
        if (window.__sitebidSetState) window.__sitebidSetState(next);
        if (window.__sitebidHydrate) window.__sitebidHydrate();
        closeSheet();
        rerender();
      };
    });
  };
  input.addEventListener('input', draw);
  el.querySelector('#pastClose').onclick = closeSheet;
  el.onclick = (event) => { if (event.target === el) closeSheet(); };
  draw();
  input.focus();
}

function ensurePickerButton() {
  const main = document.getElementById('mainArea');
  if (!main) return;
  const job = state();
  const existing = document.getElementById('pastCustomerBar');
  const show = isNewQuote(job) && (job.screen === 'discovery' || job.screen === 'landing');
  if (!show) { if (existing) existing.remove(); return; }
  if (existing) { existing.querySelector('button').textContent = t('past.button'); return; }
  const bar = document.createElement('div');
  bar.id = 'pastCustomerBar';
  bar.className = 'past-bar';
  bar.innerHTML = '<button type="button" id="btnPastCustomer" class="past-open"></button>';
  bar.querySelector('button').textContent = t('past.button');
  bar.querySelector('button').onclick = openPicker;
  main.insertBefore(bar, main.firstChild);
}

/* v014: the signature nudge is gone. Quotes stay unsigned. */

async function ensureJobBadges() {
  const job = state();
  if (!job || job.screen !== 'jobs') return;
  const nodes = Array.from(document.querySelectorAll('#mainArea [data-job-id]'));
  for (const node of nodes) {
    if (node.querySelector('.sent-chip')) continue;
    const res = await safeGet(node.dataset.jobId);
    if (!res) continue;
    let data;
    try { data = JSON.parse(res.value); } catch (e) { continue; }
    if (data.sentAt && !node.querySelector('.sent-chip')) {
      const chip = document.createElement('span');
      chip.className = 'sent-chip';
      chip.textContent = t('sent.chip');
      chip.title = t('sent.state').replace('{when}', formatSentAt(data.sentAt, getLang()));
      const anchor = node.querySelector('.status-pill');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(chip, anchor.nextSibling);
      else node.appendChild(chip);
    }
  }
}

function ensureSentState() {
  const main = document.getElementById('mainArea');
  const job = state();
  if (!main || !job) return;
  const existing = document.getElementById('sentStateJob');
  if (!job.sentAt || job.screen !== 'review') { if (existing) existing.remove(); return; }
  const text = t('sent.state').replace('{when}', formatSentAt(job.sentAt, getLang()));
  if (existing) { if (existing.textContent !== text) existing.textContent = text; return; }
  const line = document.createElement('p');
  line.id = 'sentStateJob';
  line.className = 'sent-state-job';
  line.setAttribute('role', 'status');
  line.textContent = text;
  main.insertBefore(line, main.firstChild);
}

function refresh() {
  ensureSentState();
  ensurePickerButton();
  ensureJobBadges();
}

function watch() {
  const main = document.getElementById('mainArea');
  if (!main) return;
  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; refresh(); }, 0);
  });
  observer.observe(main, { childList: true });
  document.addEventListener('click', (event) => {
    if (event.target && event.target.closest && event.target.closest('.lang-btn, #appLang')) setTimeout(refresh, 0);
  }, true);
  refresh();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
else watch();

window.__sitebidSearchJobs = searchJobs;
