/** Install, home-screen, and share helpers. No quote math lives here. */

export const SHARE_URL = 'https://computingmadeeasy.org/sitebid/';

export function isRunningStandalone(env) {
  return !!(env && (env.displayModeStandalone || env.navigatorStandalone || env.standalone));
}

/** Show the Chrome install button only after beforeinstallprompt, and never once the app is installed or already standalone. */
export function shouldShowInstallButton(state) {
  if (!state || !state.promptReady || state.installed) return false;
  return !isRunningStandalone(state);
}

/**
 * iPhone and iPad Safari, including iPadOS that reports a Mac desktop UA with touch.
 * Other iOS browsers (CriOS, FxiOS, EdgiOS) are not Safari.
 */
export function isIosSafari(env) {
  const ua = String((env && env.userAgent) || '');
  const platform = String((env && env.platform) || '');
  const touch = Number(env && env.maxTouchPoints) || 0;
  const iphone = /iPhone|iPod/.test(ua);
  const ipad = /iPad/.test(ua) || (platform === 'MacIntel' && touch > 1);
  const otherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\/|FBAN|FBAV/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua) && !otherIosBrowser;
  return (iphone || ipad) && safari;
}

export function shouldShowIosGuide(env) {
  return isIosSafari(env) && !isRunningStandalone(env);
}

export function buildShare({ title, total, url = SHARE_URL }) {
  const safeTitle = String(title || '').trim();
  const safeTotal = String(total || '').trim();
  const text = `${safeTitle}\n${safeTotal}\n${url}`;
  return {
    title: safeTitle,
    total: safeTotal,
    url,
    text,
    shareData: { title: safeTitle, text: safeTotal, url },
  };
}

export function shareWasCancelled(err) {
  return !!(err && err.name === 'AbortError');
}

/** Share when the browser can. A cancel stays a cancel. Anything else copies the same text. */
export async function deliverShare(payload, deps) {
  const share = deps && deps.share;
  const writeText = deps && deps.writeText;
  if (typeof share === 'function') {
    try {
      await share(payload.shareData);
      return { result: 'shared' };
    } catch (err) {
      if (shareWasCancelled(err)) return { result: 'cancelled' };
    }
  }
  if (typeof writeText !== 'function') return { result: 'failed' };
  try {
    await writeText(payload.text);
    return { result: 'copied' };
  } catch (err) {
    return { result: 'failed' };
  }
}

export function readInstallEnv() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  let displayModeStandalone = false;
  try {
    displayModeStandalone = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  } catch (e) { /* ignore */ }
  return {
    userAgent: nav.userAgent || '',
    platform: nav.platform || '',
    maxTouchPoints: nav.maxTouchPoints || 0,
    navigatorStandalone: nav.standalone === true,
    displayModeStandalone,
  };
}

export function bindPwaChrome() {
  if (typeof document === 'undefined') return;
  const installBtn = document.getElementById('btnInstall');
  const iosBtn = document.getElementById('btnIosGuide');
  const dialog = document.getElementById('iosGuide');
  const closeBtn = document.getElementById('iosGuideClose');
  let promptEvent = null;
  let installed = false;
  let lastFocus = null;

  function refresh() {
    const env = readInstallEnv();
    env.promptReady = !!promptEvent;
    env.installed = installed;
    if (installBtn) installBtn.hidden = !shouldShowInstallButton(env);
    if (iosBtn) iosBtn.hidden = !shouldShowIosGuide(env);
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    promptEvent = event;
    refresh();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = null;
    refresh();
  });
  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    if (mq && mq.addEventListener) mq.addEventListener('change', refresh);
  } catch (e) { /* ignore */ }

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!promptEvent) return;
      const pending = promptEvent;
      promptEvent = null;
      refresh();
      try {
        await pending.prompt();
        await pending.userChoice;
      } catch (e) { /* the browser dismissed the prompt */ }
    });
  }

  function openGuide() {
    if (!dialog) return;
    lastFocus = document.activeElement;
    dialog.hidden = false;
    if (closeBtn) closeBtn.focus();
  }
  function closeGuide() {
    if (!dialog || dialog.hidden) return;
    dialog.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  if (iosBtn) iosBtn.addEventListener('click', openGuide);
  if (closeBtn) closeBtn.addEventListener('click', closeGuide);
  if (dialog) {
    dialog.addEventListener('click', (event) => {
      if (event.target && event.target.closest && event.target.closest('[data-ios-close]')) closeGuide();
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeGuide();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => !el.hidden && !el.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }
  refresh();
}
