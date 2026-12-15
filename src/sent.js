/**
 * Mark as sent. Everything stays on the device.
 * v014: the signature nudge is gone; these are the Mark as sent helpers it used to share a file with.
 */

/** Mark as sent. Idempotent: an existing sentAt is kept. */
export function markSent(job, at = new Date().toISOString()) {
  if (!job) return job;
  if (!job.sentAt) {
    job.sentAt = at;
    delete job.nudgedAt;
    delete job.nudgeDismissed;
  }
  return job;
}

/** Undo a mis-tap. Clears the sent stamp (and any reminder fields an older version left). */
export function undoSent(job) {
  if (!job) return job;
  delete job.sentAt;
  delete job.nudgedAt;
  delete job.nudgeDismissed;
  return job;
}

/** "Dec 14, 9:41 PM" in the app language. */
export function formatSentAt(iso, lang = 'en') {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const locale = lang === 'es' ? 'es-419' : lang === 'pt' ? 'pt-BR' : 'en-US';
  return d.toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
