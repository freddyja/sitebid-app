/** Compare the running build with ./version.json. No network lives here. */

export function updateAvailable(runningSha, remote) {
  if (!runningSha || !remote || !remote.sha) return false;
  return remote.sha !== runningSha;
}

export function updateBannerText(remote) {
  return { version: remote && remote.version || '', sha7: remote && remote.sha7 || '' };
}
