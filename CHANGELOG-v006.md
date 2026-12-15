# Changelog — v006

Spanish for the whole app. English stays the default. No math, storage-key, or status-value changes.

## App language

**Settings: Language** in Project details switches between English and Español. The choice is saved in `localStorage` as `sitebid-lang`. Strings live in `src/i18n/en.js` and `src/i18n/es.js`.

The Spanish tagline is **Cotícelo en la obra.**

Buttons, headings, labels, placeholders, empty states, status names, settings, the schedule and calendar, discovery questions, price-book names, and every PDF use that dictionary. PDFs and contract text use formal usted. Status values stored on the job stay English (`Sold`, `Not Sold`, and the rest). Currency stays US dollars, so `$9,714.60` does not become `9714,60`.

## Document language

Each PDF and the QuickBooks export has its own English / Español control next to the generate or print button. It starts in English, even when the app is in Spanish. It does not change the app language or the saved job. QuickBooks column IDs stay English. Only the labels and the description text follow the document language.

## Also in this build

- `dist/version.json` records `version` `v006`, the full commit, `sha7`, and `buildDate`. About shows `v006 · build` plus the short commit.
- PNG icons at 192 and 512 sit next to `icon.svg` in the manifest.
- No Portuguese. No share, install, or update button.

Saved jobs, the price book, and `oliva-keep-margin` are unchanged.
