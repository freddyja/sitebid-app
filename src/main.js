import './base.css';
import './theme.css';
import './runtime.js';
import { bindPwaChrome } from './pwa-actions.js';
import { bindFeatures } from './features-ui.js';
import './profile-ui.js';
import './setup-flow.js';
import './customer-ui.js';

bindPwaChrome();
bindFeatures();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
