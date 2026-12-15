# SiteBid — application analysis (v001)

Source snapshot: `uploads/index.html`, a Dec 14, 2026 save of the single-file field quote tool (about 544 KB, inline CSS and vanilla JavaScript). The on-screen version label was **Nov 6 · v28**.

## What it does

It is an on-site remodeling quote and job file. An estimator captures the customer, walks discovery questions, picks rooms, answers a guided scope per room (or skips to the price list), prices the job, and prints client or internal documents. After the job is in production, the same record holds a schedule, client invoices, sub and material costs, allowances, and change orders.

## Stack (snapshot)

- One HTML file. No build, no framework, no bundler.
- CSS variables and a dark olive/gold theme. `maximum-scale=1` on the viewport.
- An IIFE of roughly 6,200 lines: catalog, wizards, pricing, project tools, and HTML document builders.
- Logos and icons embedded as base64.
- Jobs were **not** stored in `localStorage`. The file posted them to `/api/kv/` (Netlify Blobs) with an `X-Tool-Pin` header, or used `window.storage` inside a Claude artifact. The only real `localStorage` keys were `oliva-keep-margin` and `oliva-tool-pin`.
- Apple web-app meta tags and icons, but no service worker, so it was not an offline install.

## Features

- Project details: customer name, address, phone, email, date/project number, design consultant.
- Save job, all jobs, new job, duplicate, delete.
- Status pipeline: Draft, Quoted, Sold, In Production, Warranty, Closed, Not Sold. Legacy values Won and Lost migrate to Sold and Not Sold.
- Documents-from switch. The snapshot offered two issuers. The rebuild keeps two layouts, both under SiteBid.
- Client view and internal view. Internal shows unit price, sub cost, commission, and profit. Client documents omit those.
- Room types with counts, per-room wizards, full price list, custom lines, notes, internal notes, default price book.
- Summary: labor, material allowances, subtotal, percent or flat discount, grand total, draw schedule.
- Internal: sub cost, commission as a percent of labor, profit margin target, net profit.
- PDFs / HTML print documents: internal quote breakdown, client proposal (optional per-room prices), alternate proposal layout, scope of work without prices, client invoice, materials breakdown, change order, schedule calendar.
- QuickBooks copy-and-paste estimate, plus CSV export of customers, invoices, and bills with “skip already exported”.
- Project area (In Production, Warranty, Closed): Gantt, list, and month calendar; sub payments and material purchases with budgets; allowances; change orders.
- A PIN prompt before the save server would return jobs.

## Data model

Job index key `quote-index`: array of `{ id, name, address, total, status, savedAt }`.

Each job key (for example `quote_ada-martinez_<time>`) is `JSON.stringify(state)`, sometimes wrapped as `{ value: "<json>" }` by the old API.

`state` shape:

- `client`: `{ name, address, phone, email, date, consultant }`
- `mode`: `client` or `internal`
- `screen`: `jobs`, `discovery`, `landing`, `wizard`, `review`, `project`
- `jobId`, `jobStatus`
- `brand`: previously the two issuer codes; now `standard` or `alternate` after migration
- `discount`: `{ type: 'percent'|'flat', value }`
- `commissionPct` (default 10), `profitPct`, `priceFactor`
- `showRoomPrices`, `drawSchedule`, `discoveryAnswers`, `discoveryNotes`, `discoveryStep`, `landingSelection`
- `projectRooms[]`: `{ instanceId, baseType, label, qty, priceOverride, subOverride, itemNotes, itemInternalNotes, custom[], wizardNotes, wizardAnswers, wizardApplied }`
- `qty` keys: `instanceId::itemId` or `instanceId::custom::index`
- `project`: `{ schedule[], invoices[], payments[], allowanceActuals{}, changeOrders[], costBudgets{}, scheduleSettings }`
- `projectTab`

Other keys: `price-book` (`{ [itemId]: { cost, sub, updatedAt } }`), `invoice-counter`, `oliva-keep-margin` (`'1'` or `'0'`).

Schedule task: `{ id, title, phase, duration, start, pred, lag, order, progress, done, assignee, notes }`.

## Pricing math

List labor prices already include a standard 10% commission. Material lines (`material: true`) pass through at the allowance amount and are excluded from commission and sub cost.

- Effective labor unit price = base × commission factor × margin factor, rounded to cents.
- Commission factor = 1 when commission ≤ 10%. Above 10% (capped at 80%): `(1 - 0.10) / (1 - c)`.
- Margin factor is 1 until a profit target is applied. The solver sets one factor so that `(labor - sub cost - commission) / labor` equals the target (0–70%), before discount.
- Room labor = sum of effective labor prices × qty. Room material = sum of allowance prices × qty. Sub cost = sum of sub/unit × qty on labor lines only.
- Subtotal = labor + material.
- Discount is a percent of subtotal or a flat amount, clamped to the subtotal.
- Grand total = subtotal − discount.
- Commission dollars = labor × commission rate. Materials are not commissioned.
- Net profit = labor − sub cost − commission − discount. The discount comes entirely out of profit.
- Default draws: 35%, 35%, 15%, 10%, 5%. Each percent draw is `Math.round(base × percent) / 100`. A shortfall under 5 cents is absorbed by the last percent draw.
- Approved change orders add to the contract total. Pending and declined orders do not.
- Custom labor with no typed client price uses sub × 2.22 as the base, then the same factors.

## Documents (snapshot)

- Internal quote breakdown: every labor line with price, sub, commission, profit, and margin, plus flags for $0 prices and thin margin. Not for the client.
- Client proposal: scope without labor unit prices, allowance lines with amounts, optional room prices, draws, 30-day terms, signature lines.
- Second proposal layout: same content, side-by-side header and a different palette.
- Scope of work: no prices.
- Client invoice and materials breakdown.
- Change order and schedule calendar.
- QuickBooks estimate: customer fields, one line or one line per room, description under 4,000 characters, payment schedule for the customer note. No internal costs.

## Bugs found in the snapshot

1. Jobs required the network PIN service. Offline, or without that server, save failed and the job list looked empty.
2. Stepping back in a room wizard and forward again added the same quantities a second time.
3. `openJob` threw if the stored JSON was damaged, instead of telling you what to do.
4. `maximum-scale=1` blocked pinch zoom.
5. The commission field in the HTML defaulted to 0 while the job defaulted to 10% until the summary rendered.
6. A visible “Status” label was not part of the snapshot; the rebuild keeps the status on the select itself.
7. There was no service worker, so “install” did not cache the app.
8. The internal custom-line flag uses `custom: !subCost`, so only custom lines with no sub cost are called out. That matches the warning text. Left as-is.

## Rebuild notes

SiteBid keeps the math, the storage keys, and the workflows. Company names and real contact details from the snapshot are not in the product. See `src/company.js` and the changelogs.
