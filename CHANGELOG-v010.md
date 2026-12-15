# Changelog — v010

Built on v009 (b215355), which was never shipped on its own, so v010 includes the v009 header language move. Nothing is published.

## Language buttons in the header

- The header language select is now a 3-button segmented control: a simplified inline SVG flag (US, Mexico, Brazil) plus EN / ES / PT. The three flags total about 0.8 KB. No emoji, no external images.
- Accessibility: `role="radiogroup"` with `role="radio"` buttons and `aria-checked`; each button's `aria-label` is the full language name (English / Español / Português); the SVGs are `aria-hidden`; Left/Right/Up/Down/Home/End move and select; the focused button shows a visible focus ring.
- The old `#appLang` select stays in the page, visually hidden and in sync, so existing code that reads it keeps working. The choice is still saved as `sitebid-lang` and still re-renders the text.

## Sunlight mode removed

- Removed the Sunlight mode button, the `data-contrast` attribute, all `html[data-contrast="high"]` CSS, and the `sitebid-contrast` reads and writes. An old stored value is ignored.
- Removed the `sunlight` and `standardColors` strings from en/es/pt.
- Printed documents now read their colors from the same CSS tokens as the app.

## Quantity buttons (diagnosis and fix)

- The + and − handlers were never broken. On a phone, the v008 "Line photo" button made the quantity group 216px wide, and long names could not shrink, so rows ran past the right edge of their section. The section clips anything past its edge (`overflow: hidden`) and cannot be scrolled sideways.
- In Internal view at 390px, almost every row was clipped, and on rows with long names the + button (and sometimes −) sat outside the visible area, so a tap could not reach it. In Client view the Line photo button was usually the part cut off.
- Fix: the Line photo button is now a camera icon, and on screens up to 640px it moves under the + button. Names can shrink and wrap. Now every + and − button is visible and works with a real tap, in Client and Internal view.

## Sideways clipping on phones (diagnosis and fix)

- Same cause as above. The page itself never became wider than the screen, so there was nothing to scroll; the overflow was trapped inside each `details.group`.
- Fix at the source, for screens up to 640px: grid cells in `.item-row` get `min-width: 0`, names use `overflow-wrap: anywhere`, and `.qty-wrap` wraps with a max width of 162px so the camera icon drops to its own line. No overflow hiding on body and no horizontal scrolling.
- Result: 0 clipped rows at 360, 375, 390 and 414px, in Client and Internal view, in EN, ES and PT (407 rows each).

## Line photo icon

- The "Line photo" text label (about 18px bold, wrapping onto two lines and spilling out of the button) is replaced by an inline SVG camera icon using `currentColor`. The button keeps its 48px tap target, has `aria-label` set to the translated label (Line photo / Foto de la partida / Foto do item), and the SVG is `aria-hidden`.

## Backup with no saved jobs

- Cause: `storageGet('quote-index')` throws "not found: quote-index" when no job has ever been saved, and the backup loader did not catch it, so nothing downloaded.
- Fix: a missing index is treated as no saved jobs, and backup downloads a valid file with an empty jobs list.

## Same photo picked twice

- Cause: the photo file input kept its value after an upload, so choosing the same file again did not fire `change`.
- Fix: the input is cleared right after each pick.

## Bold palette (Option 3)

- The single standard look is Bold. All colors live in the `:root` block of `src/theme.css`, so a palette swap only changes values there.
- Header #06302E, "Bid" #FFB020, accent #FF6A13 with #1A0E05 text, page #F4F7F6, surface #FFF, text #0E1413, secondary text #3D4A47, link #0B5F59, total bar #0B1211 with white text and an orange top border.
- Older light-green status colors on the QuickBooks export, schedule, invoice, change order and job screens now use the success tokens. Success, warning and error meanings are kept, all at AA or better.

## Signed-job lock made visible

- On a signed job, the v008 lock silently ignored + and − taps apart from a short "prices locked" message. Custom lines and the wizard tally buttons skipped the lock.
- Now, on a signed job that has not been revised, the + and − buttons and the quantity box are disabled and greyed out (`disabled` + `aria-disabled="true"`), on price-list lines, custom lines and `.wiz-qty` alike. A visible note reads "Locked — tap Revise to make changes" (ES "Bloqueado — toque Revisar para hacer cambios", PT "Bloqueado — toque em Revisar para fazer alterações"). The Line photo camera stays usable.

## Header and total-bar spacing

- The sticky header (about 187px on a phone) and the fixed total bar (about 76px) could cover a partly visible + or − button, so the tap landed on the bar.
- Fix: `html` gets `scroll-padding-top` and `scroll-padding-bottom` from the measured header, update banner and total-bar heights plus 8px (`--sb-top`, `--sb-bottom`), re-measured on resize. `.item-row` and `.wiz-tally-row` get matching `scroll-margin`, and the list gets bottom padding so the last row clears the total bar. On phones the header is a little shorter.

## Revise flow for signed jobs

- The "Create revision" button is now **Revise**. It opens a small dialog asking for a reason. Start stays disabled while the reason is empty or only spaces.
- While a revision is open, prices and quantities unlock for price-list and custom lines, including +/− and the wizard tally. The job shows "Rev N is open…".
- On Save job, every changed line is logged with its before and after quantity and price, plus the reason and ISO times. The job is stamped Rev N (1, 2, …) and prices lock again.
- The original signature stays attached to the original version. The job shows "Revised (Rev N) — client re-signature needed" until it is signed again; signing again clears that and keeps the replaced signature with the revision entry.
- A "Revision history" list shows in the job view. The log is stored with the job, so it is included in backup and export.
- Old v008 signed jobs without revision fields load at Rev 0 with an empty log.
- All strings in EN, ES and PT.

## Customer history search

- On a new quote, a **From past customer** button (ES/PT "De un cliente anterior") opens a picker that searches the jobs saved on this device by client name, phone or address. Matching ignores case and accents, matches phone digits, and allows a one-letter typo. Newest jobs are listed first.
- Picking a job fills in the client name, address, phone, email and consultant. An optional **Copy line items** checkbox also copies the rooms and line items, with new instance ids.
- The new job has no id until it is saved, which gives it a fresh id. It is unsigned, starts at Rev 0, has no photos or signatures, and uses today's date. The past job is not changed.
- Fits at 360px. Strings in EN, ES and PT. No backend.

## Signature nudge (no backend)

- Sending a quote to the client (Email or Text) now records `sentAt` on the job.
- If a sent quote is still unsigned 24 hours or more after `sentAt`, the job shows a "Nudge client" banner with **Nudge client** and **Dismiss**, and the job list shows a small "Nudge" badge on that job.
- Nudge client opens a sheet with the prefilled, polite reminder in the app language, and buttons for email (mailto), text (sms) and Share (Web Share, when the browser has it).
- After a reminder is opened, `nudgedAt` is recorded; Dismiss records `nudgeDismissed`. Either way the banner and badge do not come back for that send. A revised job waiting for re-signature can be nudged too.
- Strings in EN, ES and PT. No accounts, services or backend.

## Version

- `version.json`, About and the version line say v010. The service worker cache is `sitebid-v010`.
- The two-room sample total stays **$9,714.60** at 0% tax.
