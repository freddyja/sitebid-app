/**
 * CLOUD SYNC CONFIG (edit here to change projects).
 * Supabase project "sitebid" (ref bcktfksytchvmvicyeum), approved by Freddy on Dec 14, 2026.
 * url and anonKey are the PUBLIC project URL and publishable (anon) key; they are safe in client code
 * because row-level security limits every row to its signed-in owner.
 * NEVER put the service_role key or any secret key here.
 * enabled stays false until Freddy approves turning sync on for devices.
 * See docs/CLOUD-SYNC-SETUP.md.
 */
export const CLOUD_SYNC = {
  enabled: false,
  url: 'https://bcktfksytchvmvicyeum.supabase.co',
  anonKey: 'sb_publishable_4ZHMb8Nm-ZXOoEKkzSORPQ_ApZkaRDC',
};

export function cloudSyncReady() {
  return CLOUD_SYNC.enabled === true && !!CLOUD_SYNC.url && !!CLOUD_SYNC.anonKey;
}
