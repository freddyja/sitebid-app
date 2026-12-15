import { COMPANY, refreshCompany, profileIsEmpty, telHref, joinParts } from './company.js';
import { t } from './i18n/index.js';


export function loadBuildStamp() {
  const targets = ['aboutBuild', 'appVersion'].map((id) => document.getElementById(id)).filter(Boolean);
  if (!targets.length || targets[0].dataset.loaded) return;
  fetch('./version.json').then((res) => res.ok ? res.json() : null).then((data) => {
    if (!data) return;
    const when = data.buildDate ? new Date(data.buildDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    const text = `${data.version} · build ${data.sha7}` + (when ? ` (${when})` : '');
    targets.forEach((el) => { el.dataset.loaded = '1'; el.textContent = text; });
  }).catch(() => {});
}

const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function fillCompanyChrome() {
  refreshCompany();
  const phone = document.getElementById('headerPhone');
  if (phone) {
    phone.textContent = COMPANY.phone;
    // Hide the phone and its " · " separator when the profile has no phone.
    const sub = phone.parentElement;
    if (sub) sub.classList.toggle('no-phone', !COMPANY.phone);
    phone.hidden = !COMPANY.phone;
  }
  const about = document.getElementById('aboutBlock');
  if (about) {
    const lines = [];
    if (COMPANY.brand || COMPANY.legalName) lines.push(`<p>${COMPANY.brand ? '<b>' + escHtml(COMPANY.brand) + '</b>' : ''}${COMPANY.brand && COMPANY.legalName ? ' · ' : ''}${escHtml(COMPANY.legalName)}</p>`);
    if (COMPANY.address) lines.push(`<p>${escHtml(COMPANY.address)}</p>`);
    const contact = [];
    const tel = telHref(COMPANY.phone);
    if (COMPANY.phone) contact.push(tel ? `<a href="${tel}">${escHtml(COMPANY.phone)}</a>` : escHtml(COMPANY.phone));
    if (COMPANY.email) contact.push(`<a href="mailto:${escHtml(COMPANY.email)}">${escHtml(COMPANY.email)}</a>`);
    if (COMPANY.website) contact.push(`<a href="https://${escHtml(COMPANY.website.replace(/^https?:\/\//, ''))}">${escHtml(COMPANY.website)}</a>`);
    if (contact.length) lines.push(`<p>${contact.join('<br>')}</p>`);
    if (COMPANY.license) lines.push(`<p>${escHtml(COMPANY.license)}</p>`);
    const prompt = profileIsEmpty()
      ? `<p class="profile-prompt"><button type="button" id="btnProfileSetup" class="profile-setup">${t('profile.setup')}</button></p>`
      : `<p class="profile-edit-row"><button type="button" id="btnProfileEdit" class="profile-edit">${t('profile.edit')}</button></p>`;
    about.innerHTML = `
      <h2>${t('about')}</h2>
      <p class="about-tag">${t('tagline')}</p>
      <p id="aboutBuild">v014</p>
      ${lines.join('\n      ')}
      ${prompt}`;
    const open = about.querySelector('#btnProfileSetup, #btnProfileEdit');
    if (open) open.onclick = () => { if (window.__sitebidOpenProfile) window.__sitebidOpenProfile(); };
    loadBuildStamp();
  }
}

// Print/PDF colors come from the same CSS custom properties as the app (src/theme.css :root).
function token(name, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch (e) { return fallback; }
}

export function pdfThemeCss() {
  const header = token('--primary', '#0B1211');
  const rule = token('--link', '#0B5F59');
  const zebra = token('--zebra', '#F4F7F6');
  const border = token('--border', '#C3CFCC');
  const wmSite = token('--print-wm-site', '#0B1211');
  const wmBid = token('--print-wm-bid', '#0B5F59');
  return `
    body{background:#fff !important;color:#000 !important;}
    .pr-wordmark,.wordmark-lockup{font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:28px;letter-spacing:0;}
    .wm-site{color:${wmSite};}
    .wm-bid{color:${wmBid};}
    .pr-tagline{font-family:Arial,sans-serif;font-size:12px;letter-spacing:.4px;color:#000;margin-top:4px;}
    .pr-header{border-bottom:2px solid ${rule} !important;}
    .pr-title,.pr-group-title,.pr-draw-title,.pr-summary-title,.pr-terms-title,.pr-label{color:${header} !important;}
    .pr-room-title{color:${header} !important;border-bottom:2px solid ${rule} !important;}
    .pr-item:nth-child(even),table.qb tbody tr:nth-child(even){background:${zebra};}
    .pr-summary{background:${header} !important;color:#fff !important;border-top:none !important;padding:16px 14px !important;}
    .pr-summary .pr-sum-row,.pr-summary .pr-sum-row:nth-child(even){background:transparent !important;color:#fff !important;}
    .pr-summary .pr-summary-title,.pr-summary .pr-sum-row,.pr-summary .pr-sum-row span,.pr-summary .pr-draw-title{color:#fff !important;}
    .pr-sum-row{border-bottom-color:${border} !important;}
    table.qb th{color:${header};}
    a{color:${rule};}
    @page{margin:0.7in;}
    .room-table{width:100%;border-collapse:collapse;margin:0 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:13px;page-break-inside:auto;}
    .room-table caption{caption-side:top;text-align:left;font-weight:800;font-size:18px;color:${header};padding:10px 0 6px;border-bottom:2px solid ${rule};}
    .room-table th{text-align:left;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:${header};padding:8px 6px;border-bottom:1px solid ${border};}
    .room-table td{padding:8px 6px;border-bottom:1px solid ${border};vertical-align:top;}
    .room-table td.num,.room-table th.num{text-align:right;white-space:nowrap;width:18%;}
    .room-table tr.grp td{font-weight:700;font-size:11px;letter-spacing:.04em;text-transform:uppercase;background:${zebra};color:${header};}
    .room-table tr:nth-child(even):not(.grp) td{background:${zebra};}
    .pr-signatures{break-inside:avoid;margin-top:28px;}
  `;
}

export function injectPdfTheme(html) {
  const block = `<style id="sitebid-pdf-theme">${pdfThemeCss()}</style>`;
  if (html.includes('</head>')) return html.replace('</head>', block + '</head>');
  return block + html;
}
