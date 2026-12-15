# Changelog — v007

Install, home screen, and share. Built on v006. The quote math, stored keys, and status values are unchanged.

## Install app

Chrome and Android can offer to install SiteBid. **Install app** stays hidden until the browser fires `beforeinstallprompt`, then calls `prompt()`. It hides after `appinstalled`, and whenever the app is already running standalone (`display-mode: standalone` or `navigator.standalone`).

## Add to Home Screen

Safari on iPhone and iPad shows **Add to Home Screen**. That includes iPadOS when it reports itself as a Mac with touch. The button opens a dialog: the Share icon, then Add to Home Screen, then Add. The same steps are in Spanish. The button stays hidden in standalone, and it does not appear in other browsers.

## Share

On the estimate, **Share** sends the title `SiteBid estimate: <client or job>`, the grand total, and `https://computingmadeeasy.org/sitebid/`. The text has no internal margins or commission. If Web Share is missing or fails for a reason other than the person cancelling, SiteBid copies that same text and shows **Copied**. The QuickBooks copy button is still there.

English and Spanish labels cover the buttons, the dialog, and the share title.
