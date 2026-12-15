/** A signed document locks its prices until the user starts a revision. */

export function signRecord({ name, total, at = new Date().toISOString(), image = '' }) {
  return { name: String(name || '').trim(), total, at, image };
}

export function pricesLocked(state, docType = 'proposal') {
  const sig = state && state.signatures && state.signatures[docType];
  return !!(sig && sig.name && !sig.revision);
}

export function createRevision(state, docType = 'proposal') {
  const next = { ...state, signatures: { ...(state.signatures || {}) } };
  delete next.signatures[docType];
  return next;
}
