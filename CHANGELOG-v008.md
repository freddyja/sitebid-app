# Changelog — v008

The home screen is six sections with labeled rows inside Systems, Features, and Other. Drywall is a guided scope with Tampa Bay prices. Backup, updates, Portuguese, photos, signatures, sales tax, and send-to-client are in this build. Nothing is published.

## Home

Exactly six top-level sections: Kitchens, Bathrooms, Closets, Systems, Features, Other. Systems has Interior and Exterior. Features has Indoor and Outdoor living. Other has Rooms & spaces and Admin. A row with no loaded scope file is not shown. On a phone, a row with more than four tiles collapses behind Show all. Each type is `src/data/scopes/<type>.js`. The registry is ready for the interior and exterior files that arrive later. Ids and prices of the scopes already loaded are unchanged.

## Locked v007 prices

Freddy approved every existing v007 price on Dec 14, including the lines that sit above the Tampa market: shiplap, gas line, insulation, new circuit, tile floor, baseboard, crown, drywall repair, and the front door at $6,400 ($1,400 install plus the $5,000 allowance). Those prices are unchanged. New interior and exterior lines use the researched prices.

## Interior and exterior scopes

Twenty interior sections and fourteen exterior sections are loaded from the research files, each as its own catalog entry and wizard. Plumbing still opens with the original eight `p-*` lines, and electrical with the original seven `e-*` lines. Those prices are unchanged. New groups follow them. Kitchen permit and haul fees that the wizard added are removed when an exterior permit line is on the job, so the two are not both charged. Spanish comes from the research maps. Portuguese is in `src/i18n/scope-phrases.js`.

## Drywall

Drywall is a guided scope. `cost` is the client price and `sub` is 45% of that, rounded to the cent. A typical 12×12 new hang (384 SF of Level 4 walls and 144 SF of Level 4 ceiling) is **$2,550.72** before tax and extra commission. Tear-out already includes haul-off. Home prep and cover is not in this catalog. Kitchen, bathroom, and closet drywall lines are unchanged. The Spanish name is Tablaroca. Portuguese is Gesso acartonado.

## New in this build

- **Back up all jobs** writes one versioned JSON file (jobs, price book, settings, photos, signatures) through Web Share or a download. **Restore from backup** merges by job id and asks before replacing a job that already exists.
- Cloud sync is a storage adapter designed for an email magic link, one jobs table, and row-level security by user id. It ships disabled, with empty url and anonKey. The SQL and policies are in `docs/CLOUD-SYNC-SETUP.md`.
- The app checks `./version.json` on load, when the tab becomes visible, and when the window is focused. A different build shows a banner. **Update now** saves the job, asks the waiting service worker to activate, and reloads. **Check for updates** shows the current version and build.
- Portuguese (Brazil) is in the app language toggle and in every document language control (English / Español / Português), including QuickBooks copy. Stored values and QuickBooks field ids stay language-neutral.
- Job and line photos use a camera or gallery input, compress to about 1600px JPEG, and stay in IndexedDB. Thumbnails have a caption and a confirmed delete. Photos are in the backup. The proposal has **Include photos**.
- The signature pad (pointer, clear, undo) records the signer, the date and time, and the document total on the proposal, a change order, or an invoice. A signed proposal shows **Signed** and locks prices until **Create revision**.
- Settings has a sales-tax percent (default 0) and a mode: materials only (default), all lines, or no tax. Tax is its own line on the totals, the proposal, the invoice, and the QuickBooks text. At 0% the two-room total stays **$9,714.60**.
- **Email to client** and **Text to client** are on the estimate, the change order, and the invoice. The phone share sheet can attach the printable document. Otherwise SiteBid downloads the file and opens a mailto or sms link. No server sends mail.

## Also

- New controls are in English, Spanish, and Portuguese, and they follow sunlight mode.
- The service worker cache is `sitebid-v008`.
- About shows **v008 · build** plus the short commit. `version.json` uses the America/New_York date.
- Documents are printable HTML. Use Print or Save as PDF in the browser. There is no PDF library in this build.

## Cloud sync config (pricelock v002, Dec 14 2026)

Freddy approved embedding the Supabase project URL and publishable (anon) key for the "sitebid" project in `src/cloud-sync.js`. Sync stays `enabled: false` until he approves turning it on for devices. No service_role or secret key is in source.
