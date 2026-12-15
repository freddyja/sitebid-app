/**
 * On-device job storage. No account and no lock.
 * Keys match the previous tool so a browser that already has saved jobs can open them:
 * quote-index, each job id, price-book, invoice-counter, and the margin preference below.
 */

export const KEEP_MARGIN_KEY = 'oliva-keep-margin';

/** Accept a raw JSON value or the previous {value: ...} envelope. */
export function decodeStored(raw) {
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      && Object.keys(parsed).length === 1 && Object.prototype.hasOwnProperty.call(parsed, 'value')) {
      const v = parsed.value;
      return typeof v === 'string' ? v : JSON.stringify(v);
    }
  } catch (e) { /* raw string is the value */ }
  return raw;
}

export async function storageSet(key, value) {
  localStorage.setItem(key, value);
  return { ok: true };
}

export async function storageGet(key) {
  const raw = localStorage.getItem(key);
  if (raw == null) throw new Error('not found: ' + key);
  return { value: decodeStored(raw) };
}

export async function storageDelete(key) {
  localStorage.removeItem(key);
  return { ok: true };
}

export async function safeGet(key) {
  try { return await storageGet(key); }
  catch (e) { return null; }
}

export function keepMarginOn(fallback) {
  try {
    const v = localStorage.getItem(KEEP_MARGIN_KEY);
    return v === null ? !!fallback : v === '1';
  } catch (e) { return !!fallback; }
}

export function writeKeepMargin(on) {
  try { localStorage.setItem(KEEP_MARGIN_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
}
