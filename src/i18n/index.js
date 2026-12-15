import { ui as enUi, phrases as enPhrases } from './en.js';
import { ui as esUi, phrases as esPhrases } from './es.js';
import { ui as ptUi, phrases as ptPhrases } from './pt.js';
import { es as esScope, pt as ptScope } from './scope-phrases.js';

const UI = { en: enUi, es: esUi, pt: ptUi };
const PHRASES = {
  en: enPhrases,
  es: Object.assign({}, esScope, esPhrases),
  pt: Object.assign({}, ptScope, ptPhrases),
};
const LANGS = ['en', 'es', 'pt'];

const LANG_KEY = 'sitebid-lang';
const DOC_PREFIX = 'sitebid-doc-lang-';

let appLang = 'en';
let docLang = null;
let onChange = null;

function storage() {
  try { return globalThis.localStorage; } catch (e) { return null; }
}

export function initLang() {
  const ls = storage();
  try {
    const v = ls && ls.getItem(LANG_KEY);
    if (LANGS.includes(v)) appLang = v;
  } catch (e) { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = appLang === 'pt' ? 'pt-BR' : appLang === 'es' ? 'es' : 'en';
}

export function getLang() { return appLang; }

export function setLang(next) {
  appLang = LANGS.includes(next) ? next : 'en';
  const ls = storage();
  try { if (ls) ls.setItem(LANG_KEY, appLang); } catch (e) { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = appLang === 'pt' ? 'pt-BR' : appLang === 'es' ? 'es' : 'en';
  applyDom();
  if (onChange) onChange();
}

export function onLangChange(fn) { onChange = fn; }

function active() { return docLang || appLang; }

export function t(key) {
  const table = UI[active()] || enUi;
  return table[key] ?? enUi[key] ?? key;
}

export function phrase(value) {
  if (value == null) return value;
  const text = String(value);
  const lang = active();
  if (lang === 'en') return text;
  return (PHRASES[lang] && PHRASES[lang][text]) || text;
}

export function withDocLang(lang, fn) {
  const prev = docLang;
  docLang = LANGS.includes(lang) ? lang : 'en';
  try { return fn(); }
  finally { docLang = prev; }
}

export function docLangFor(type) {
  const ls = storage();
  try {
    const v = ls && ls.getItem(DOC_PREFIX + type);
    if (LANGS.includes(v)) return v;
  } catch (e) { /* ignore */ }
  return 'en';
}

export function setDocLang(type, lang) {
  const v = LANGS.includes(lang) ? lang : 'en';
  const ls = storage();
  try { if (ls) ls.setItem(DOC_PREFIX + type, v); } catch (e) { /* ignore */ }
}

export function docLangSelect(type) {
  const v = docLangFor(type);
  return `<label class="doc-lang">${t('docLang')}<select data-doclang="${type}" aria-label="${t('docLang')}">${docLangOptions(v)}</select></label>`;
}

export function bindDocLang(root) {
  if (!root) return;
  root.querySelectorAll('[data-doclang]').forEach((sel) => {
    if (sel.dataset.bound) return;
    sel.dataset.bound = '1';
    sel.addEventListener('change', () => setDocLang(sel.dataset.doclang, sel.value));
  });
}

export function docLangOptions(selected) {
  return [
    ['en', 'English'],
    ['es', 'Español'],
    ['pt', 'Português'],
  ].map(([value, label]) => `<option value="${value}"${selected === value ? ' selected' : ''}>${label}</option>`).join('');
}

export function selectedDocLang(root, type) {
  const sel = root && root.querySelector ? root.querySelector(`[data-doclang="${type}"]`) : null;
  if (sel && LANGS.includes(sel.value)) return sel.value;
  return docLangFor(type);
}

export function applyDom() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  const status = document.getElementById('jobStatus');
  if (status) {
    [...status.options].forEach((opt) => {
      opt.textContent = t('statusPrefix') + t('status.' + opt.value);
    });
  }
  document.querySelectorAll('[data-doclang]').forEach((sel) => {
    sel.setAttribute('aria-label', t('docLang'));
  });
}

export function uiKeys() {
  return Object.keys(enUi);
}

export function phraseKeys() {
  return Object.keys(enPhrases);
}
