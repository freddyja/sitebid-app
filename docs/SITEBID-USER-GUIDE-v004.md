# SiteBid — user guide

Quote it on site. Cotícelo en la obra. Orce na obra. SiteBid is the estimate you build with the customer, on your phone or tablet. Jobs stay on this device until you back them up or restore them.

## Language

English is the default. Open **Project details** and use **Settings: Language** to switch the app to Español or Português. The choice stays on this device.

Each PDF, and the QuickBooks export, has its own **Document language** control: English, Español, or Português. That control starts in English. It does not change the rest of the app, and it does not rewrite the saved job. QuickBooks column names stay in English. The words in the description follow the document language.

Contracts and PDFs in Spanish use formal usted. Portuguese uses Brazilian wording.

## Home screen

After the name and phone, or from **Pick rooms**, the screen asks **What are we quoting?** Tap a tile to add it. A second tap removes it. **×n** means you can add more than one: the − and + sit on the tile after you select it.

There are six sections:

- **Kitchens**, **Bathrooms**, and **Closets**
- **Systems**, with **Interior** (electrical, plumbing, drywall, flooring, and the later interior trades) and **Exterior** (roofing, siding, windows, and the later exterior trades)
- **Features**, with **Indoor** (fireplace, entertainment center, dry bar) and **Outdoor living** (decks, patios, porches, pools, fencing, landscaping, driveways, carports)
- **Other**, with **Rooms & spaces** and **Admin** (design, engineering, custom project, change order)

A heading or a row appears only when that group has a scope loaded. Interior systems, exterior systems, outdoor living, and rooms and spaces are loaded. On a phone, a row with more than four tiles shows four and a **Show all** button.

**Start guided questions →** walks the scope. **Skip to full price list** opens the line items so you can type quantities yourself. **+ Add room** on a job you already started uses this same screen.

Drywall (tablaroca in Spanish, gesso acartonado in Portuguese) walks through new hang, replacement, repairs, or popcorn removal, then square feet, ceiling, board type, finish level, and texture. A typical 12×12 room with Level 4 walls and ceiling is $2,550.72 before tax. Tear-out already includes haul-off, so do not add the haul fee on top of it.

## Start a job

1. Open SiteBid. If you already have jobs, you land on **Your Jobs**. Tap **+ New Job** or **New job**.
2. Put the customer name, job address, and phone in **Project details**. Email, date, and design consultant can wait.
3. Tap **Pick rooms** if you do not need the rest of the questions. Or answer them and tap **Next**. There are 19 discovery questions; skipping them is one step.
4. On **What are we quoting?**, tap each area you are pricing.
5. Tap **Start guided questions →**, or **Skip to full price list**.

## Price it

The bar at the bottom is the grand total. Open it for labor, allowances, discount, sales tax, and the draw schedule.

**Sales tax %** defaults to 0. **Tax applies to** is Materials only, All lines, or No tax. Materials only is the usual Florida remodel setting: tax is on allowances, not on labor. At 0% the total matches the quote with no tax line. When the rate is above zero, **Sales tax** and **Amount due** appear under the grand total, on the proposal, on the invoice, and in the QuickBooks text.

**Client view** is what you can show in the room. **Internal** is for you: sub cost, commission, and profit. Those numbers stay off the proposal, the scope, the QuickBooks paste, and the share text.

Tap **Share** on the estimate. It sends the job name, the grand total, and https://computingmadeeasy.org/sitebid/. If the phone cannot share, SiteBid copies that text and shows **Copied**.

**Line photo** on a row, and **Job photos** in project details, open the camera or the gallery. SiteBid stores a JPEG about 1600 pixels wide in this browser, with a caption. **Delete photo** asks first. Check **Include photos** on the proposal to print them.

**Sign** opens a pad for the proposal, a change order, or an invoice. Write with a finger or a pointer, then enter the signer’s name. SiteBid stores the name, the date and time, and the document total, and prints them in the signature block. A signed proposal shows **Signed** and will not change prices until you tap **Create revision**.

**Email to client** and **Text to client** are on the estimate, each change order, and each invoice. SiteBid builds the printable document and hands it to the phone’s share sheet so Mail can attach it. If the phone cannot share a file, SiteBid downloads the document and opens a mail or text draft with the client’s address, subject, and a short body. SiteBid does not send anything itself. Use **Print or Save as PDF** in the browser when you need a PDF file. This build does not include a PDF library.

Tap **Save job** before you leave the page. **All jobs** is the list. Status runs Draft → Quoted → Sold → In Production → Warranty → Closed, or Not Sold. The stored status stays in English. The name on screen follows the app language.

**In Production**, **Warranty**, and **Closed** open the project area: schedule (list, month, Gantt), client invoices, sub and material costs, allowances, and change orders. The client-invoice form follows the app language.

## Backup and updates

**Back up all jobs** saves one JSON file: jobs, the price book, settings, photos, and signatures. Share it or download it. **Restore from backup** adds jobs this device does not have. When both copies share an id, SiteBid shows which one is newer and waits for **Keep this device** or **Use the backup**.

A newer copy of SiteBid shows a banner. **Update now** saves the open job and reloads. **Check for updates** shows the version and the short build id when you are already current.

Cloud sync is not turned on. There is no account in this build.

## Install it

**Install app** shows up in Chrome on Android after the browser is ready to install SiteBid. It does not show once SiteBid is already on the home screen.

On iPhone or iPad Safari, **Add to Home Screen** opens a short guide: tap the Share icon, then Add to Home Screen, then Add. The same steps follow the app language.

## Documents

**Documents from** is SiteBid or **SiteBid — alternate format**. Both use the same company details. Alternate only changes the header layout.

- **Generate proposal (PDF)** — client proposal. Check **Show each room price** if the customer should see room totals. Check **Include photos** to print job photos.
- **Proposal — alternate format (PDF)**
- **Scope of work (no prices)**
- **Internal quote breakdown (PDF)** — internal view only
- **QuickBooks estimate (copy and paste)** — from the quote
- From the project and the jobs list: invoices, materials breakdown, change orders, schedule calendar, and QuickBooks CSV files. You can skip rows you already exported.

Use **Print or Save as PDF** in the document. **Sunlight mode** is for outdoors. Your choice stays on this device.

About shows **v008 · build** and the short commit of this copy.

## Company block on documents

SiteBid Remodeling Co.  
1200 Demo Parkway, Suite 100, Tampa, FL 33600  
(813) 555-0142 · estimates@sitebid.example · sitebid.example  
Certified General Contractor Lic. # SB-0000142 (demo)

Checks are payable to SiteBid Remodeling Co. Edit `src/company.js` to change this everywhere.
