# SiteBid

SiteBid is an on-site remodeling quote tool. It runs in the browser. Quotes, invoices, schedules, and exports stay in `localStorage` on the device. There is no server and no account.

Quote it on site.

## Scripts

```bash
npm install
npm test
npm run build
```

`npm test` checks the quote math, the color contrast pairs, and that English and Spanish use the same strings with the same totals. `npm run build` writes a static site to `dist/`, including `version.json`.

## Hosting

`dist/` is plain files. Put that folder on any static host, including under a subpath such as `/sitebid/` — for example `https://computingmadeeasy.org/sitebid/`.

The Vite `base` is `./`, so the built HTML points at `./assets/…`, `./manifest.webmanifest`, `./icon.svg`, `./icon-192.png`, and `./icon-512.png`. The manifest `start_url` and `scope` are `./`, and the service worker is registered as `./sw.js`. From a page at `https://computingmadeeasy.org/sitebid/`, those resolve inside `/sitebid/` and the worker’s scope is `https://computingmadeeasy.org/sitebid/`.

Serve the folder as `/sitebid/` with a trailing slash (or as `/sitebid/index.html`). Company details live in `src/company.js`.

The version shown in About is **v008 · build** plus the short commit id from `dist/version.json`. The home screen groups the work into Kitchens, Bathrooms, Closets, Systems, Features, and Other. Drywall is a guided scope; its prices are still zero until the local numbers are entered in `DRYWALL_PRICES_TODO` usage in `src/data/catalog.js`. The build date is the calendar day in America/New_York. English is the default. **Settings: Language** switches the app to Español and stores the choice on this device. Each PDF and the QuickBooks export has its own English / Español control, which starts in English and does not change the app language.

**Share** on the estimate sends the job name, the grand total, and `https://computingmadeeasy.org/sitebid/`. It does not include internal margins. **Install app** appears in Chrome after the browser offers to install. **Add to Home Screen** appears in Safari on iPhone and iPad and explains the Share, then Add to Home Screen, steps.
