import { t } from './i18n/index.js';
import { PROFILE_FIELDS, readProfile, writeProfile, phoneHint, emailHint, profileIsEmpty } from './company.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const INPUT = {
  legalName: { type: 'text', auto: 'organization' },
  brand: { type: 'text', auto: 'off' },
  phone: { type: 'tel', auto: 'tel', mode: 'tel' },
  street: { type: 'text', auto: 'street-address' },
  city: { type: 'text', auto: 'address-level2' },
  state: { type: 'text', auto: 'address-level1' },
  zip: { type: 'text', auto: 'postal-code' },
  email: { type: 'email', auto: 'email', mode: 'email' },
  website: { type: 'text', auto: 'url' },
  license: { type: 'text', auto: 'off' },
};

function sheet() {
  let el = document.getElementById('profileSheet');
  if (!el) {
    el = document.createElement('div');
    el.id = 'profileSheet';
    el.className = 'profile-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'profileTitle');
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

function refreshChrome() {
  import('./chrome.js').then((m) => m.fillCompanyChrome()).catch(() => {});
  if (window.__sitebidRerender) window.__sitebidRerender();
  updateTopButton();
}

export function openProfile() {
  const p = readProfile();
  const el = sheet();
  const fields = PROFILE_FIELDS.map((key) => {
    const cfg = INPUT[key];
    const hint = key === 'phone' ? '<p class="profile-hint" id="hint-phone"></p>' : key === 'email' ? '<p class="profile-hint" id="hint-email"></p>' : '';
    const format = key === 'phone' ? '<p class="profile-format">' + esc(t('profile.phoneFormat')) + '</p>' : key === 'email' ? '<p class="profile-format">' + esc(t('profile.emailFormat')) + '</p>' : '';
    return '<div class="profile-field profile-field-' + key + '">'
      + '<label for="pf-' + key + '">' + esc(t('profile.' + key)) + '</label>'
      + '<input id="pf-' + key + '" name="' + key + '" type="' + cfg.type + '" autocomplete="' + cfg.auto + '"' + (cfg.mode ? ' inputmode="' + cfg.mode + '"' : '') + ' value="' + esc(p[key]) + '">'
      + format + hint + '</div>';
  }).join('');
  el.innerHTML = '<form class="profile-panel" id="profileForm" novalidate>'
    + '<div class="profile-head"><h2 id="profileTitle">' + esc(t('profile.title')) + '</h2>'
    + '<button type="button" class="profile-close" id="profileClose" aria-label="' + esc(t('profile.close')) + '">✕</button></div>'
    + '<p class="profile-intro">' + esc(t('profile.intro')) + '</p>'
    + '<div class="profile-grid">' + fields + '</div>'
    + '<p class="profile-saved" id="profileSaved" role="status" hidden>' + esc(t('profile.saved')) + '</p>'
    + '<div class="profile-actions"><button type="submit" id="profileSave" class="primary">' + esc(t('profile.save')) + '</button>'
    + '<button type="button" id="profileDone">' + esc(t('profile.done')) + '</button></div>'
    + '</form>';
  el.hidden = false;
  const form = el.querySelector('#profileForm');
  const hints = () => {
    const ph = phoneHint(form.phone.value);
    const eh = emailHint(form.email.value);
    const hp = form.querySelector('#hint-phone');
    const he = form.querySelector('#hint-email');
    hp.textContent = ph ? t(ph) : '';
    he.textContent = eh ? t(eh) : '';
    hp.hidden = !ph;
    he.hidden = !eh;
  };
  form.phone.addEventListener('input', hints);
  form.email.addEventListener('input', hints);
  hints();
  const close = () => { el.hidden = true; el.innerHTML = ''; refreshChrome(); };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const next = {};
    for (const key of PROFILE_FIELDS) next[key] = form[key].value;
    writeProfile(next);
    hints();
    const saved = form.querySelector('#profileSaved');
    saved.hidden = false;
    refreshChrome();
  });
  el.querySelector('#profileClose').onclick = close;
  el.querySelector('#profileDone').onclick = close;
  el.onclick = (event) => { if (event.target === el) close(); };
  el.querySelector('#pf-legalName').focus();
}

function ensureSettingsButton() {
  const row = document.querySelector('.save-row.settings-row');
  if (!row || document.getElementById('btnBusinessProfile')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btnBusinessProfile';
  btn.textContent = t('profile.button');
  btn.onclick = openProfile;
  row.appendChild(btn);
}

function relabel() {
  const btn = document.getElementById('btnBusinessProfile');
  if (btn) btn.textContent = t('profile.button');
}

/* v012: main-screen button, outside Project details. */
function bindTopButton() {
  const btn = document.getElementById('btnBusinessProfileTop');
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = '1';
  btn.onclick = () => { if (window.__sitebidOpenProfile) window.__sitebidOpenProfile(); else openProfile(); };
}
function updateTopButton() {
  const btn = document.getElementById('btnBusinessProfileTop');
  if (!btn) return;
  const empty = profileIsEmpty();
  const p = readProfile();
  const unfinished = !((p.legalName || p.brand || '').trim() && (p.phone || '').trim());
  btn.classList.toggle('is-empty', empty);
  btn.classList.toggle('needs-finish', unfinished);
  const dot = btn.querySelector('.bp-dot');
  if (dot) dot.hidden = !unfinished;
  if (dot) dot.setAttribute('aria-label', t('profile.finish'));
  const tag = btn.querySelector('.bp-setup');
  if (tag) tag.hidden = !empty;
  btn.setAttribute('aria-label', t('profile.button') + (unfinished ? ' — ' + (empty ? t('profile.setup') : t('profile.finish')) : ''));
}

function start() {
  ensureSettingsButton();
  bindTopButton();
  updateTopButton();
  document.addEventListener('click', (event) => {
    if (event.target && event.target.closest && event.target.closest('.lang-btn, #appLang')) setTimeout(() => { relabel(); updateTopButton(); }, 0);
  }, true);
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}
if (typeof window !== 'undefined') { window.__sitebidOpenProfile = openProfile; window.__sitebidRefreshProfileButton = updateTopButton; }
