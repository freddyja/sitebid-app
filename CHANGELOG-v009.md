# Changelog — v009

Small UI change on top of v008 (build 56a740a). Nothing is published.

## Language picker in the header

- The app language select (`#appLang`: English, Español, Português) moved out of the collapsed **Project details** bar into the main header, at the top of the header actions. It is always visible on the main screen without opening anything.
- The old "Settings: Language" row is removed from Project details, so there is only one picker. The id `#appLang` is unchanged, and the existing wiring in `src/runtime.js` still applies: the saved choice (`sitebid-lang`) loads on start and shows in the select, and changing it saves the choice and re-renders the text.
- The select has a visually hidden `<label for="appLang">` that follows the app language (Language / Idioma), plus `aria-label`.
- Compact pill style that matches the header buttons. It works on phone (about 375px) and iPad, and in sunlight mode.

## Unchanged

- All v008 features, scopes, and prices. The two-room sample total stays **$9,714.60** at 0% tax.
- Cloud sync stays disabled. Only the public Supabase URL and publishable key are in source.

## Also

- The service worker cache is `sitebid-v009`.
- About shows **v009 · build** plus the short commit. `version.json` says v009.
- New test file `tests/v009-header-lang.test.mjs`.
