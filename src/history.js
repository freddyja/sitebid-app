/** Customer history search over jobs saved on this device. No server. */

export function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function digits(text) { return String(text || '').replace(/\D/g, ''); }

function editDistanceAtMost1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** True when query matches name, phone or address: case/accent-insensitive substring, phone digits, or a one-typo word match. */
export function matchesCustomer(query, client) {
  const q = normalize(query);
  if (!q) return true;
  const c = client || {};
  const fields = [c.name, c.address, c.phone, c.email].map(normalize);
  if (fields.some((f) => f.includes(q))) return true;
  const qd = digits(query);
  if (qd.length >= 3 && digits(c.phone).includes(qd)) return true;
  const words = fields.join(' ').split(/[^a-z0-9]+/).filter(Boolean);
  const qWords = q.split(/[^a-z0-9]+/).filter(Boolean);
  return qWords.length > 0 && qWords.every((qw) => words.some((w) => w.startsWith(qw) || (qw.length >= 4 && editDistanceAtMost1(qw, w))));
}

/** jobs: [{ id, savedAt, data }]. Newest first, filtered by the query. */
export function searchJobs(jobs, query) {
  return (jobs || [])
    .filter((job) => job && job.data && matchesCustomer(query, job.data.client))
    .sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
}

function remapKeys(obj, oldId, newId) {
  if (!obj || typeof obj !== 'object') return obj || {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k.startsWith(oldId + '::') ? newId + k.slice(oldId.length) : k] = v;
  return out;
}

/**
 * Build a new job from a past job's client details (quotes are always unsigned). copyLines copies rooms and line items with fresh instance ids.
 * The caller assigns nothing: jobId stays null until the new job is saved, which creates a fresh id.
 */
export function jobFromPast(past, { copyLines = false, today = '' } = {}) {
  const src = (past && past.data) || past || {};
  const c = src.client || {};
  const job = {
    client: { name: c.name || '', address: c.address || '', phone: c.phone || '', email: c.email || '', date: today, consultant: c.consultant || '' },
    mode: 'client',
    screen: 'review',
    jobId: null,
    jobStatus: 'Draft',
    discount: { type: 'percent', value: 0 },
    commissionPct: src.commissionPct === undefined ? 10 : src.commissionPct,
    discoveryAnswers: {},
    discoveryStep: 0,
    landingSelection: {},
    projectRooms: [],
    activeInstanceId: null,
    wiz: { queue: [], queueIndex: 0, stepIndex: 0, answers: {} },
    projectTab: 'schedule',
  };
  if (copyLines && Array.isArray(src.projectRooms)) {
    const stamp = Date.now().toString(36);
    job.projectRooms = src.projectRooms.map((inst, i) => {
      const oldId = inst.instanceId;
      const newId = 'r' + stamp + i;
      const copy = JSON.parse(JSON.stringify(inst));
      copy.instanceId = newId;
      for (const field of ['qty', 'priceOverride', 'subOverride', 'itemNotes', 'itemInternalNotes']) {
        if (copy[field]) copy[field] = remapKeys(copy[field], oldId, newId);
      }
      delete copy.photos;
      return copy;
    });
    job.activeInstanceId = job.projectRooms.length ? job.projectRooms[0].instanceId : null;
    if (src.discount) job.discount = JSON.parse(JSON.stringify(src.discount));
    if (!job.projectRooms.length) job.screen = 'landing';
  } else {
    job.screen = 'landing';
  }
  return job;
}

/**
 * v013: Duplicate. Copies rooms, quantities, prices, notes and client details into a new draft:
 * no sent stamp, no invoices or project data, and no id (a new id is made when it is saved).
 * v014: quotes are unsigned, so any signature or revision fields left on an old job are dropped from the copy.
 * The caller sets a fresh empty project.
 */
export function duplicateAsDraft(src) {
  const copy = JSON.parse(JSON.stringify(src || {}));
  copy.jobId = null;
  copy.jobStatus = 'Draft';
  for (const key of LEGACY_SIGNATURE_FIELDS.concat(['sentAt', 'project'])) delete copy[key];
  copy.screen = (copy.projectRooms || []).length ? 'review' : 'landing';
  copy.projectTab = 'schedule';
  if (!copy.client) copy.client = { name: '', address: '', phone: '', email: '', date: '', consultant: '' };
  return copy;
}

/**
 * v013: which screen a saved job opens on. The guided questions are gone, so jobs saved mid-question
 * ("discovery", "wizard") or on the old room picker open on their rooms, or on the price list if they have none.
 */
export function screenForOpenedJob(job) {
  const rooms = (job && job.projectRooms) || [];
  const s = job && job.screen;
  if (s === 'project') return 'project';
  return rooms.length ? 'review' : 'landing';
}

/** v014: fields older versions stored for signatures, the signature nudge and the Revise flow. Never read. */
export const LEGACY_SIGNATURE_FIELDS = ['signatures', 'signature', 'nudgedAt', 'nudgeDismissed', 'revisionOpen', 'revAt', 'rev', 'revisionLog', 'needsResign'];

function hasSelectedWork(job) {
  return ((job && job.projectRooms) || []).some((inst) => Object.values((inst && inst.qty) || {}).some((v) => (Number(v) || 0) > 0));
}

/**
 * v014: which view a saved job opens in. Jobs saved by v014 keep their view (Pitch, Client view or Internal).
 * Older jobs open on the trade-first pitch when they have selected work, otherwise on Client view.
 * Signatures on old jobs are ignored: the quote opens unsigned and fully editable.
 */
export function modeForOpenedJob(job) {
  const m = job && job.mode;
  if (job && job.appVersion === 'v014' && (m === 'pitch' || m === 'client' || m === 'internal')) return m;
  if (m === 'internal') return 'internal';
  return hasSelectedWork(job) ? 'pitch' : 'client';
}
