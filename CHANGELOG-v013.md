# SiteBid v013 — changelog

Built on v012 (bebd298). Staging build only: not published, pushed, deployed or sent.

## 1. Warm contractor palette (replaces Bold)
- New tokens in src/theme.css: header sand #F6E9D5, page #FBF4E8, cards #FFFDF8, text #2B2118 / #4A2F1D, accent terracotta #B8431C with white text, field borders #857055.
- Applied to the header, flags, view switch, Business profile button, totals panel, draw schedule, Include photos box, setup card, Send sheet, profile form, accordion headers, price-list sections and jobs list.
- Fixed the live v012 problems: the expanded totals panel now has dark labels on a light card; the Include photos label is dark on a light box; the empty square beside DRAW SCHEDULE is now a labelled 44px "Edit draws" button; the expanded panel no longer slides over the header, so the grey pill under the view switch is no longer cut off.
- Force-dark protection: color-scheme: light on :root and <meta name="color-scheme" content="light">; no prefers-color-scheme dark rules.
- DOM audit fixes: every text field and select has a #857055 border (3:1 or better); the QuickBooks estimate and Internal breakdown buttons and the "+ Internal" note button were re-colored to pass 4.5:1.

### Contrast check (tests/v013-warm-contrast.test.mjs, WCAG AA: text 4.5:1, UI borders 3:1)

| Pair | Text | Background | Ratio | Needs |
|---|---|---|---|---|
| Body text on page | #2B2118 | #FBF4E8 | 14.40 | 4.5 |
| Body text on cards, sheets, setup card, profile form, Send sheet | #2B2118 | #FFFDF8 | 15.49 | 4.5 |
| Secondary text on page | #5E4E3E | #FBF4E8 | 7.29 | 4.5 |
| Secondary text on cards and sheets | #5E4E3E | #FFFDF8 | 7.84 | 4.5 |
| Header text and tagline on sand header | #2B2118 | #F6E9D5 | 13.15 | 4.5 |
| Header secondary text (Field quotes, Project details) | #5E4E3E | #F6E9D5 | 6.65 | 4.5 |
| Wordmark "Site" on header | #4A2F1D | #F6E9D5 | 10.22 | 4.5 |
| Wordmark "Bid" on header | #B8431C | #F6E9D5 | 4.55 | 4.5 |
| Inactive flag and view-switch text on toggle track | #2B2118 | #EFE0CB | 12.15 | 4.5 |
| Active flag / Client view: white on terracotta | #FFFFFF | #B8431C | 5.44 | 4.5 |
| Business profile and Install buttons | #4A2F1D | #FFFDF8 | 12.04 | 4.5 |
| "Set up" tag and Finish profile dot on button (text) | #FFFFFF | #B8431C | 5.44 | 4.5 |
| Totals panel: grand total amount | #4A2F1D | #FFFDF8 | 12.04 | 4.5 |
| Totals panel: "Project grand total" label and caret | #5E4E3E | #FFFDF8 | 7.84 | 4.5 |
| Totals panel: room rows, Labor, Materials, Subtotal, Discount, Grand total, Draw rows | #2B2118 | #FFFDF8 | 15.49 | 4.5 |
| Totals panel: Draw schedule title and Edit draws button | #4A2F1D | #FFFDF8 | 12.04 | 4.5 |
| Include photos / Show room prices label on its box | #2B2118 | #FBF4E8 | 14.40 | 4.5 |
| Accordion section header name | #2B2118 | #FFFDF8 | 15.49 | 4.5 |
| Accordion section total | #4A2F1D | #FFFDF8 | 12.04 | 4.5 |
| Accent buttons (Share, Save, Generate proposal): white on terracotta | #FFFFFF | #B8431C | 5.44 | 4.5 |
| Primary buttons: white on brown | #FFFFFF | #4A2F1D | 12.24 | 4.5 |
| Secondary buttons: brown on warm white | #4A2F1D | #FFFDF8 | 12.04 | 4.5 |
| Links on cards | #9A3A18 | #FFFDF8 | 6.90 | 4.5 |
| Links on page | #9A3A18 | #FBF4E8 | 6.42 | 4.5 |
| Update banner | #FFFFFF | #4A2F1D | 12.24 | 4.5 |
| Saved indicator / success text on success tint | #146C2E | #E3F3E7 | 5.67 | 4.5 |
| Success text on cards | #146C2E | #FFFDF8 | 6.43 | 4.5 |
| Warning text on warning tint (lock note, invoice reminder) | #8A4B08 | #FEF3C7 | 6.10 | 4.5 |
| Body text on warning tint (nudge, invoice reminder link) | #2B2118 | #FEF3C7 | 14.14 | 4.5 |
| Danger text on cards | #B3261E | #FFFDF8 | 6.43 | 4.5 |
| Draft chip | #2B2118 | #EFE0CB | 12.15 | 4.5 |
| Input, checkbox and select borders on cards (UI) | #857055 | #FFFDF8 | 4.65 | 3 |
| Input, checkbox and select borders on page (UI) | #857055 | #FBF4E8 | 4.32 | 3 |
| Header toggle / button outlines on sand header (UI) | #857055 | #F6E9D5 | 3.94 | 3 |
| Header toggle outline on its track (UI) | #857055 | #EFE0CB | 3.64 | 3 |
| Secondary button outline on page (UI) | #4A2F1D | #FBF4E8 | 11.20 | 3 |
| Totals panel top edge on page (UI) | #B8431C | #FBF4E8 | 4.98 | 3 |
| Header bottom edge vs page (UI) | #B8431C | #FBF4E8 | 4.98 | 3 |
| Focus ring on cards (UI) | #1D4ED8 | #FFFDF8 | 6.59 | 3 |
| Focus ring on header (UI) | #1D4ED8 | #F6E9D5 | 5.60 | 3 |

### Rendered DOM audit (headless Chrome, 390px, EN/ES/PT, 33 screens and states, 41,816 checks, 0 failures)
Screens: front price list, every section open, Kitchen and Bathroom with all groups open (Client and Internal), expanded totals (Client and Internal), Project details, Business profile form, setup card, Send sheet, jobs list. Lowest ratio per color pair:

| Color pair | Kind | Lowest ratio | Needs |
|---|---|---|---|
| #857055 on #F6E9D5 | field border (UI) | 3.94 | 3 |
| #757575 on #FFFDF8 | placeholder | 4.53 | 4.5 |
| #B8431C on #F6E9D5 | text | 4.55 | 3 |
| #857055 on #FFFDF8 | field border (UI) | 4.65 | 3 |
| #B8431C on #FBF4E8 | text | 4.98 | 4.5 |
| #B8431C on #FFFDF8 | text | 5.35 | 4.5 |
| #FFFFFF on #B8431C | text | 5.44 | 4.5 |
| #146C2E on #E3F3E7 | text | 5.67 | 4.5 |
| #146C2E on #FBF4E8 | text | 5.98 | 4.5 |
| #B3261E on #FBF4E8 | text | 5.98 | 4.5 |
| #146C2E on #FFFDF8 | text | 6.43 | 4.5 |
| #B3261E on #FFFDF8 | text | 6.43 | 4.5 |
| #5E4E3E on #F6E9D5 | text | 6.65 | 4.5 |
| #9A3A18 on #FFFDF8 | text | 6.90 | 4.5 |
| #5E4E3E on #FBF4E8 | text | 7.29 | 4.5 |
| #5E4E3E on #FFFDF8 | text | 7.84 | 4.5 |
| #4A2F1D on #F6E9D5 | text | 10.22 | 3 |
| #4A2F1D on #FBF4E8 | text | 11.20 | 4.5 |
| #4A2F1D on #FFFDF8 | text | 12.04 | 4.5 |
| #2B2118 on #EFE0CB | text | 12.15 | 4.5 |
| #FFFFFF on #4A2F1D | text | 12.24 | 4.5 |
| #2B2118 on #F6E9D5 | text | 13.15 | 4.5 |
| #111827 on #E5E7EB | text | 14.33 | 4.5 |
| #2B2118 on #FBF4E8 | text | 14.40 | 3 |
| #2B2118 on #FFFDF8 | text | 15.49 | 4.5 |
| #2B2118 on #FFFDF8 | field text | 15.49 | 4.5 |
| #000000 on #EFEFEF | text | 18.26 | 4.5 |

## 2. Invoice create fixed
- "Create invoice" threw "h is not a function" because a local t hid the translation function. It now shows "Invoice created".
- A new AST scope test (tests/v013-shadow-t.test.mjs) flags any t() call where a local t is in scope. It found three more crashes of the same kind, now fixed: the schedule list "Not scheduled" label and the change-order card Email / Text / document-language labels.

## 3. Guided questions removed
- No "Question 1 of 19" wizard, no "Start guided questions" landing and no per-room "Redo questions" button. The app opens straight to the price list; nothing is required to start a quote.
- Customer name and contact are still captured in Project details and on the Send sheet.
- Old jobs: a job saved in the wizard or discovery questions opens on its rooms (first room if none was active) with the same quantities and totals; a job with no rooms opens on the price list. Saved discovery answers still show read-only in Project details and on documents. Answers to an unfinished room's questions were never turned into quantities in v012 either, so that room opens with its full price list at zero.
- An empty room added by mistake can be removed with "Remove room" (never on a signed job).

## 4. Full dropdown sections
- Every price-list section (Kitchens, Bathrooms, Closets, Systems, Features, Other) is one accordion that shows all its rooms when open. Show all / Show less and the partial lists are gone. Inside a room every group shows all its lines when open.
- Totals, +/-, photos, custom lines, signed-job locks and Revise are unchanged.

## 5. Save and resume
- Every change autosaves (about half a second after typing stops, and when the app is hidden or closed). The last open job reopens on launch. A small "Saved" pill sits in the Project details bar.
- Autosave does not close an open revision; Save job still finishes it (Rev goes up then).
- All jobs and New job autosave first, so they no longer ask about unsaved changes.

## 6. Duplicate
- A one-tap Duplicate button in the totals panel copies rooms, quantities and client details into a new unsigned draft: no signature, no sent date, no invoices, Rev 0, new id. From past customer is kept.

## 7. Header
- Row 1: logo and tagline on the left, flags on the right. Row 2: view switch, Business profile button and install button in one row at 360, 390 and 414 in EN, ES and PT. On phones the profile button reads "Profile" / "Perfil" and install is a 44px icon; their full names stay as spoken labels. Finish profile dot kept. All tap targets are 44px or larger.

## New strings (EN / ES / PT)
pick.title, pick.addTitle, pick.intro, pick.add, pick.back, room.remove, install.short, profile.short, draws.edit, save.saved, save.saving, dup.button, dup.done.

## Version
- v013, service worker cache sitebid-v013.
