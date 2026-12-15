import './base.css';
import './theme.css';
import './runtime.js';
import { bindPwaChrome } from './pwa-actions.js';
import { bindFeatures } from './features-ui.js';

bindPwaChrome();
bindFeatures();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
