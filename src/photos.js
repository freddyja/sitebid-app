/** Photo bytes live in IndexedDB. localStorage only keeps the job. */

export const PHOTO_DB = 'sitebid-photos';
export const PHOTO_STORE = 'photos';
export const PHOTO_MAX = 1600;

export function fitSize(width, height, max = PHOTO_MAX) {
  const longest = Math.max(width || 0, height || 0);
  if (!longest || longest <= max) return { width: width || 0, height: height || 0 };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function photoRecord({ id, jobId, lineKey = '', caption = '', createdAt = new Date().toISOString(), dataUrl = '' }) {
  return { id, jobId, lineKey, caption, createdAt, dataUrl };
}
