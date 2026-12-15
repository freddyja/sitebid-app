/** Versioned on-device backup. Restore never overwrites a job without a choice. */

export const BACKUP_VERSION = 1;

export function buildBackup({ jobs = [], priceBook = null, settings = {}, photos = [], exportedAt = new Date().toISOString() } = {}) {
  return {
    app: 'SiteBid',
    backupVersion: BACKUP_VERSION,
    exportedAt,
    jobs: jobs.map((job) => ({ id: job.id, savedAt: job.savedAt || '', data: job.data })),
    priceBook,
    settings,
    photos,
  };
}

export function planRestore(currentJobs, backup) {
  const incoming = (backup && backup.jobs) || [];
  const byId = new Map(currentJobs.map((job) => [job.id, job]));
  const add = [];
  const conflicts = [];
  for (const job of incoming) {
    const current = byId.get(job.id);
    if (!current) { add.push(job); continue; }
    const currentAt = Date.parse(current.savedAt || '') || 0;
    const incomingAt = Date.parse(job.savedAt || '') || 0;
    conflicts.push({
      id: job.id,
      name: (job.data && job.data.client && job.data.client.name) || job.id,
      current,
      incoming: job,
      newer: incomingAt >= currentAt ? 'incoming' : 'current',
    });
  }
  return { add, conflicts };
}

/** decisions: { [jobId]: 'current' | 'incoming' } */
export function applyRestore(currentJobs, plan, decisions = {}) {
  const kept = new Map(currentJobs.map((job) => [job.id, job]));
  for (const job of plan.add) kept.set(job.id, job);
  for (const conflict of plan.conflicts) {
    const choice = decisions[conflict.id] || conflict.newer;
    kept.set(conflict.id, choice === 'current' ? conflict.current : conflict.incoming);
  }
  return [...kept.values()];
}
