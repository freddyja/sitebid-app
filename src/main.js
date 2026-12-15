import './base.css';
import './theme.css';
import './runtime.js';
import { bindPwaChrome } from './pwa-actions.js';

bindPwaChrome();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
