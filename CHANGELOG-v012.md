# Changelog — v012

Built on v011 (6ecbeeb). Staging only; nothing is published.

## Business profile button on the main screen

- A clear **Business profile** button now sits in the header, on its own row between the logo/flags/view switch row and the "Project details ▾ / New quote" bar. It is visible without opening Project details or scrolling.
- It has a small building icon (inline SVG, `aria-hidden`) next to the label.
- It opens the same Business profile form as the other entry points (`window.__sitebidOpenProfile`).
- When the profile is empty, the button gets a subtle orange outline and a small "Set up" tag (ES/PT "Configurar").
- The existing entry points stay: the Business profile button in Project details, and the setup/edit button in About.
- Label in EN, ES and PT. Fits at 360, 390 and 414.

## Version

- `version.json`, About and the version line say v012. The service worker cache is `sitebid-v012`.
- The two-room sample total stays **$9,714.60**.

## Minimal setup flow

- Nothing is required to start a quote. The first screen still goes straight to the guided questions or the price list.
- The first time you tap Share, Email to client or Text to client while the business name (legal name or brand) or the phone is empty, a small card asks only for **business name** and **phone**, with **Save** and **Skip for now**. Save writes to the existing Business profile.
- Gentle rule (chosen for this build):
  - Once a business name and a phone are both saved, the card never shows again.
  - After **Skip for now**, that job is not asked again for the rest of the session.
  - Each job is asked at most once per page session, even if the card was closed with Save and a field is still empty.
  - A later session may ask again, once per job, and only while a field is still empty.
  - An unsaved job keeps the same key after it is saved, so saving does not cause a second ask.
- The Send sheet asks for the **customer name** plus only the contact for the chosen method (email for email, phone for text). The values are stored on the job and prefilled when the job already has them.
- On the first invoice created while the profile has no phone, a non-blocking one-line reminder appears above the invoice list and opens the Business profile. It only shows for that first job.
- Every other profile field stays optional and never blocks anything.
- The front-screen Business profile button shows a small **Finish profile** dot (with an aria label) until a name and a phone are both saved.
- All new strings are in EN, ES and PT.

## Accordion sections

- Every house section header on the quote screen (for example "Design & Permitting $7,194") is now a real `<button>` that expands and collapses its line items. The old `<details>`/`<summary>` sections are gone, so every section header behaves the same way.
- The chevron flips, `aria-expanded` and `aria-controls` are set, the panel is a labelled region, and Enter and Space toggle it.
- The section total stays visible while the section is collapsed.
- Default: the first section of each room, and any section with a quantity above 0, start expanded. The rest start collapsed.
- Open and closed state is remembered per job for the session.
- +/−, line photos, signed-job locks, Revise and the grand total keep working. Headers still toggle on a signed (locked) job.
- The total bar's ▲ (summary toggle) is a different control and is unchanged.

## Tests

- `tests/v012-setup-accordion.test.mjs` covers the setup rule, the Share/Send hooks, the Send sheet customer fields, the invoice reminder, the Finish profile dot, EN/ES/PT strings, and the accordion markup and defaults.
