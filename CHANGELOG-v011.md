# Changelog — v011

Built on v010 (23ee6ab). Staging only; nothing is published.

## Mark as sent

- The send sheet (Email to client / Text to client, and the document send sheet) now has a **Mark as sent** button.
- Tapping Send, email, text or Share no longer stamps `sentAt`. Only **Mark as sent** stamps it, and that is what starts the 24-hour nudge clock.
- The job shows the sent state, for example "Sent Dec 14, 10:22 PM", at the top of the job, and the job list shows a small green **Sent** chip (on the card and on the Current job panel).
- Idempotent: tapping Mark as sent again keeps the first timestamp.
- **Undo** clears the stamp, and any nudge or dismiss state tied to it, for a mis-tap.
- Mark as sent on a quote that was never saved now saves the job (giving it an id), so the stamp is kept. Before, an unsaved quote lost `sentAt`.
- The rest of the nudge logic is unchanged.
- Strings in EN, ES and PT.

## Business profile

- New **Settings > Business profile** screen (a Business profile button in the Project details settings row) with: legal business name, short brand name (optional), phone, street, city, state, ZIP, email, website, license line.
- Saved on the device inside the `sitebid-settings` object, the same place as the other settings, so backup and restore include it.
- Everything reads from the profile: the front-screen header line, the quote header (standard and alternate layouts), invoice, change-order and schedule footers and headers, the "questions, call" line, the signature labels, and the About panel.
- About tap-to-call is built from the profile phone: digits only, `tel:+1XXXXXXXXXX` for a 10-digit US number or an 11-digit number starting with 1. The hard-coded `tel:+18135550142` is removed. No call link when the phone is empty.
- Fresh device: the profile is empty. The demo company name, the 555 number, the demo address, email, website and license are gone from the app. Empty fields are left out, with no stray separators and no "call ." text. The header shows only "Field quotes" when there is no phone. About shows a small **Set up your business profile** button that opens the screen; once filled, it shows **Edit business profile**.
- Validation is light: format hints under phone and email, and nothing blocks saving.
- Fits at 360.
- The license text in the en/es/pt files is removed; the license line comes from the profile.
- Strings in EN, ES and PT.

## Version

- `version.json`, About and the version line say v011. The service worker cache is `sitebid-v011`.
- The card line reads "v011 · build <sha7> (Dec 14, 2026)".
- The two-room sample total stays **$9,714.60**.
