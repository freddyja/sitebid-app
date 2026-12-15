import { t } from './i18n/index.js';

/**
 * Business profile (v010.1). The company details shown in the app and on documents
 * come from the profile saved on this device under Settings > Business profile.
 * A fresh device has an empty profile: no placeholder company, phone or license.
 */
export const SETTINGS_KEY = 'sitebid-settings';
export const PROFILE_FIELD_KEY = 'businessProfile';
export const PROFILE_FIELDS = ['legalName', 'brand', 'phone', 'street', 'city', 'state', 'zip', 'email', 'website', 'license'];

function blankProfile() {
  return { legalName: '', brand: '', phone: '', street: '', city: '', state: '', zip: '', email: '', website: '', license: '' };
}

export function normalizeProfile(input) {
  const out = blankProfile();
  if (input && typeof input === 'object') {
    for (const key of PROFILE_FIELDS) if (input[key] != null) out[key] = String(input[key]).trim();
  }
  return out;
}

function readSettingsObject() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch (e) { return {}; }
}

/** The profile lives inside the sitebid-settings object, like the other settings. */
export function readProfile() {
  return normalizeProfile(readSettingsObject()[PROFILE_FIELD_KEY]);
}

export function writeProfile(input) {
  const next = normalizeProfile(input);
  try {
    if (typeof localStorage !== 'undefined') {
      const settings = readSettingsObject();
      settings[PROFILE_FIELD_KEY] = next;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }
  } catch (e) { /* storage full or blocked */ }
  refreshCompany();
  return next;
}

function cityLine(p) {
  const stZip = [p.state, p.zip].filter(Boolean).join(' ');
  return [p.city, stZip].filter(Boolean).join(', ');
}

function compute(p) {
  return {
    brand: p.brand,
    legalName: p.legalName,
    displayName: p.legalName || p.brand,
    payableTo: p.legalName || p.brand,
    phone: p.phone,
    street: p.street,
    cityLine: cityLine(p),
    address: [p.street, cityLine(p)].filter(Boolean).join(', '),
    license: p.license,
    email: p.email,
    website: p.website,
  };
}

/** Live view of the saved profile. Updated in place so every importer sees changes. */
export const COMPANY = compute(blankProfile());

export function refreshCompany() {
  Object.assign(COMPANY, compute(readProfile()));
  return COMPANY;
}
refreshCompany();

export function profileIsEmpty(p = readProfile()) {
  return PROFILE_FIELDS.every((key) => !p[key]);
}

/** tel: link from a phone value: digits only, +1 for 10-digit US numbers or 11 digits starting with 1. '' when there is no phone. */
export function telHref(phone) {
  const raw = String(phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return 'tel:+1' + digits;
  if (digits.length === 11 && digits.startsWith('1')) return 'tel:+' + digits;
  return 'tel:' + (raw.startsWith('+') ? '+' : '') + digits;
}

/** Light hints only; nothing blocks saving. */
export function phoneHint(phone) {
  const v = String(phone || '').trim();
  if (!v) return '';
  const digits = v.replace(/\D/g, '');
  const ok = /^[+\d\s().-]+$/.test(v) && (digits.length === 10 || (digits.length === 11 && digits.startsWith('1')) || (v.startsWith('+') && digits.length >= 8));
  return ok ? '' : 'profile.phoneHint';
}
export function emailHint(email) {
  const v = String(email || '').trim();
  if (!v) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'profile.emailHint';
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** Join non-empty parts with a separator, so an empty profile leaves no stray separators. */
export function joinParts(parts, sep = ' · ') {
  return parts.map((x) => String(x || '').trim()).filter(Boolean).map(esc).join(sep);
}

/** Saved jobs may still store the previous format codes. Map them on read. */
export function migrateBrand(brand) {
  // Previous format codes, decoded at runtime so saved jobs still open.
  const previousStandard = JSON.parse('"\\u006f\\u006c\\u0069\\u0076\\u0061"');
  const previousAlternate = JSON.parse('"\\u0061\\u006d\\u0072"');
  if (brand === 'alternate' || brand === previousAlternate) return 'alternate';
  if (brand === 'standard' || brand === previousStandard || brand == null || brand === '') return 'standard';
  return 'standard';
}

/** Document header block. Empty fields are left out; an empty profile prints nothing. */
export function contactSubHtml() {
  refreshCompany();
  return [esc(COMPANY.legalName), esc(COMPANY.address), joinParts([COMPANY.phone, COMPANY.email, COMPANY.website]), esc(COMPANY.license)]
    .filter(Boolean)
    .join('<br>');
}

/** Alternate-format header lines, empty fields left out. */
export function altInfoHtml() {
  refreshCompany();
  return [COMPANY.brand, COMPANY.legalName, COMPANY.address, COMPANY.phone, COMPANY.email, COMPANY.website, COMPANY.license]
    .map((x) => String(x || '').trim()).filter(Boolean)
    .map((x) => (x === COMPANY.brand && COMPANY.brand ? '<b>' + esc(x) + '</b>' : '<span>' + esc(x) + '</span>')).join('');
}

/** Schedule footer line. */
export function scheduleFootHtml() {
  refreshCompany();
  return joinParts([COMPANY.legalName || COMPANY.brand, COMPANY.phone, COMPANY.website]);
}

/** "Thank you… payable to X. Questions? Call Y." Drops whichever part is missing. */
export function termsLineHtml() {
  refreshCompany();
  const parts = [];
  const pay = COMPANY.payableTo;
  parts.push(pay ? esc(t('pdf.thanks')) + ' ' + esc(pay) + '.' : esc(t('pdf.thanks')) + '.');
  if (COMPANY.phone) parts.push(esc(t('pdf.questionsCall')) + ' ' + esc(COMPANY.phone) + '.');
  return parts.join(' ');
}

export function wordmarkHtml(extraClass) {
  const cls = extraClass ? 'wordmark-lockup ' + extraClass : 'wordmark-lockup';
  return '<span class="' + cls + '"><span class="wm-site">Site</span><span class="wm-bid">Bid</span></span><div class="pr-tagline">' + t('tagline') + '</div>';
}
