# SiteBid v014 — changelog

Built on v013 (7191e01). Local build only: not pushed, not published to computingmadeeasy.org, App Center not updated, no GitHub Pages.

## 1. Trade-first pitch is the main customer screen
- New **Pitch** button beside **Client view** (and Internal) in the header. EN "Pitch", ES "Presentar", PT "Apresentar".
- The pitch opens on "What needs fixing": one card per trade that has selected work, each with a problem count ("2 problems"). Trades with no selected lines are hidden.
- Trades come from the budget list in this order: Design & Permitting, Demo & Prep, Framing & Structural, Drywall, Concrete, Plumbing, Electrical, HVAC, Cabinetry & Countertops, Tile & Flooring, Painting & Finishes, Other.
- Placement (src/trades.js, src/pitch.js): a line goes to its section's trade using the existing v013 group mapping (moved unchanged from runtime.js, so the budget places lines the same way). Mixed sections (sections naming two or more trades, plus the close-out and accessories sections) and sections the mapping cannot place use the existing name guess. Custom lines use the saved category, then the price-list section they came from, then the section they sit in, then the name guess. A short pitch-only word list (A/C register, thermostat, panel, repipe, valve, etc.) is used only when the v013 guesses return Other.
- Tap a trade to see its selected problems across rooms. Each line shows the item, room, quantity and unit, and line price. The same item in two rooms appears twice.
- Each selected line (quantity above zero) has a prompted note. It is the existing client-visible line note. There is one prompt per trade (for example "What is the electrical problem?"), translated EN/ES/PT. Notes are optional, and blank notes are removed. Internal notes are never shown.
- Notes can be added in the pitch and in **Client view**: selected lines in Client view now have a "+ Note" / "Edit note" button that uses the same trade prompt.
- **Preview pitch** groups by trade: item, room, quantity and unit, price, quoted note, trade subtotal, then the grand total. Discount, sales tax and amount due appear when set. If nothing is selected, the pitch says so and offers Client view. Photos appear at the end when Include photos is on. Internal costs, sub costs, margins, commission and internal notes never appear.
- Opening a saved job that has selected work opens on the Pitch (older jobs). Jobs saved by v014 keep the view they were in. Adding a room switches to Client view so its price list opens.
- The room-by-room proposal PDF, scope of work, QuickBooks estimate and internal breakdown are unchanged.

## 2. Signatures removed entirely
- Removed: signature capture pad, Sign button, signed badge, signed-job price lock and lock note, signature nudge (banner, Nudge button, Dismiss, list badge), and the Revise-for-signed-jobs flow with its revision status and history.
- Deleted src/signature.js and src/nudge.js. Mark as sent moved to src/sent.js (unchanged behavior).
- Quotes stay in one unsigned state. Old saved jobs that have signatures, revision fields or nudge fields still load. Those fields are kept in the saved data but never read, so the quote opens unsigned and fully editable. Duplicate and "use a past customer" do not copy them.
- Printed proposals, change orders and invoices no longer print a saved signature image or signer name. The blank client signature line on the paper documents is kept. "Print for signature" on change orders is now "Print change order".
- Removed the sign.*, rev.* and nudge.* strings from EN/ES/PT and their CSS.

## 3. Custom-line form translated
- Custom-line form labels are translated to Spanish and Portuguese: Add from price list, Line item, placeholder, Unit (unit names translated, saved values unchanged), Qty, Your cost / unit, Client price / unit, Category and Pick automatically (category names translated), Material allowance, Add line, the price hints, the Added toast, Remove and the allowance tag.

## 4. Kept as in v013
- Warm contractor palette (header #F6E9D5, page #FBF4E8, cards #FFFDF8, text #2B2118 / #4A2F1D, accent #B8431C with white text). New pitch colors were checked against WCAG AA (tests/v014-pitch.test.mjs).
- EN/ES/PT flag buttons, Share, Install, and update checks on open and on return to the app, with Update now and Check for updates (Check for updates is also on the pitch).
- Invoices, Business profile, past-customer quotes, Mark as sent, autosave and resume, Duplicate, photos, and quantity fixes. Saved job photos now load when the app opens, so Include photos works on the pitch preview and proposal without adding a photo first.
- Guided questions stay removed.
- Locked prices are unchanged: no catalog or price-book price was edited, and the pitch shows the same quoted client prices as the quote.

## 5. Tests
- npm test: 109 tests, 109 pass, 0 fail. New file tests/v014-pitch.test.mjs (trade mapping, pitch data, note prompts, grouped preview, signature removal, old signed-job loading, custom-line labels, contrast).
- Updated for the signature removal only: tests/features.test.mjs (signature lock test replaced with a removal check), tests/v010-revise.test.mjs (Revise tests replaced with removal checks), tests/v010-history-nudge.test.mjs (nudge tests replaced with removal checks; new jobs no longer get rev fields; markSent imported from sent.js), tests/v011-sent-profile.test.mjs (imports from sent.js; nudge-clock test replaced), tests/v013-features.test.mjs (Duplicate drops all signature and revision fields; no Revise flow), tests/v010-fixes.test.mjs (quantity buttons without the signed-job lock; version strings now v014).
- Browser tests: tests/browser/v014-browser.py (Playwright + headless Chrome, 390px phone width), including loading a saved job that has an old signature.
