# SiteBid — user guide

Quote it on site. Cotícelo en la obra. SiteBid is the estimate you build with the customer, on your phone or tablet. Nothing is uploaded.

## Language

English is the default. Open **Project details** and use **Settings: Language** to switch the app to Español. The choice stays on this device.

Each PDF, and the QuickBooks export, has its own **Document language** control next to the generate or print button. That control starts in English. It does not change the rest of the app, and it does not rewrite the saved job. QuickBooks column names stay in English. The words in the description follow the document language.

Contracts and PDFs in Spanish use formal usted.

## Start a job

1. Open SiteBid. If you already have jobs, you land on **Your Jobs**. Tap **+ New Job** or **New job**.
2. Put the customer name, job address, and phone in **Project details**. Email, date, and design consultant can wait.
3. Tap **Pick rooms** if you do not need the rest of the questions. Or answer them and tap **Next**. There are 19 discovery questions; skipping them is one step.
4. Tap each room you are pricing. Use **+** and **−** when there is more than one kitchen or bath.
5. Tap **Start guided questions** for the room-by-room scope, or **Skip questions — go straight to full list** to type quantities yourself.

## Price it

The bar at the bottom is the grand total. Open it for labor, allowances, discount, and the draw schedule.

**Client view** is what you can show in the room. **Internal** is for you: sub cost, commission, and profit. Those numbers stay off the proposal, the scope, the QuickBooks paste, and the share text.

Tap **Share** on the estimate. It sends the job name, the grand total, and https://computingmadeeasy.org/sitebid/. If the phone cannot share, SiteBid copies that text and shows **Copied**.

Tap **Save job** before you leave the page. **All jobs** is the list. Status runs Draft → Quoted → Sold → In Production → Warranty → Closed, or Not Sold. The stored status stays in English. The name on screen follows the app language.

**In Production**, **Warranty**, and **Closed** open the project area: schedule (list, month, Gantt), client invoices, sub and material costs, allowances, and change orders.

## Install it

**Install app** shows up in Chrome on Android after the browser is ready to install SiteBid. It does not show once SiteBid is already on the home screen.

On iPhone or iPad Safari, **Add to Home Screen** opens a short guide: tap the Share icon, then Add to Home Screen, then Add. The same steps are in Spanish when the app language is Español.

## Documents

**Documents from** is SiteBid or **SiteBid — alternate format**. Both use the same company details. Alternate only changes the header layout.

- **Generate proposal (PDF)** — client proposal. Check **Show each room price** if the customer should see room totals.
- **Proposal — alternate format (PDF)**
- **Scope of work (no prices)**
- **Internal quote breakdown (PDF)** — internal view only
- **QuickBooks estimate (copy and paste)** — from the quote
- From the project and the jobs list: invoices, materials breakdown, change orders, schedule calendar, and QuickBooks CSV files. You can skip rows you already exported.

Use **Print or Save as PDF** in the document. **Sunlight mode** is for outdoors. Your choice stays on this device.

About shows **v007 · build** and the short commit of this copy.

## Company block on documents

SiteBid Remodeling Co.  
1200 Demo Parkway, Suite 100, Tampa, FL 33600  
(813) 555-0142 · estimates@sitebid.example · sitebid.example  
Certified General Contractor Lic. # SB-0000142 (demo)

Checks are payable to SiteBid Remodeling Co. Edit `src/company.js` to change this everywhere.
