import { COMPANY } from './company.js';
import { t } from './i18n/index.js';

const CONTRAST_KEY = 'sitebid-contrast';

export function storedContrast() {
  try { return localStorage.getItem(CONTRAST_KEY) === '1'; }
  catch (e) { return false; }
}

export function setStoredContrast(on) {
  try { localStorage.setItem(CONTRAST_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
}

export function loadBuildStamp() {
  const targets = ['aboutBuild', 'appVersion'].map((id) => document.getElementById(id)).filter(Boolean);
  if (!targets.length || targets[0].dataset.loaded) return;
  fetch('./version.json').then((res) => res.ok ? res.json() : null).then((data) => {
    if (!data) return;
    const text = `${data.version} · build ${data.sha7}`;
    targets.forEach((el) => { el.dataset.loaded = '1'; el.textContent = text; });
  }).catch(() => {});
}

export function applyContrast(on) {
  document.documentElement.dataset.contrast = on ? 'high' : 'standard';
  const btn = document.getElementById('contrastToggle');
  if (btn) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? t('standardColors') : t('sunlight');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', on ? '#0B1A30' : '#1F2F4A');
}

export function fillCompanyChrome() {
  const phone = document.getElementById('headerPhone');
  if (phone) phone.textContent = COMPANY.phone;
  const about = document.getElementById('aboutBlock');
  if (about) {
    about.innerHTML = `
      <h2>${t('about')}</h2>
      <p class="about-tag">${t('tagline')}</p>
      <p id="aboutBuild">v006</p>
      <p><b>${COMPANY.brand}</b> · ${COMPANY.legalName}</p>
      <p>${COMPANY.address}</p>
      <p><a href="tel:+18135550142">${COMPANY.phone}</a><br>
      <a href="mailto:${COMPANY.email}">${COMPANY.email}</a><br>
      <a href="https://${COMPANY.website}">${COMPANY.website}</a></p>
      <p>${t('company.license')}</p>`;
    loadBuildStamp();
  }
  const toggle = document.getElementById('contrastToggle');
  if (toggle && !toggle.dataset.wired) {
    toggle.dataset.wired = '1';
    toggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.contrast !== 'high';
      setStoredContrast(next);
      applyContrast(next);
    });
  }
}

export function pdfThemeCss() {
  const high = document.documentElement.dataset.contrast === 'high';
  const header = high ? '#0B1A30' : '#1F2F4A';
  const rule = high ? '#00534D' : '#0F766E';
  const zebra = high ? '#FFFFFF' : '#F4F6F8';
  const border = high ? '#000000' : '#D1D5DB';
  return `
    body{background:#fff !important;color:#000 !important;}
    .pr-wordmark,.wordmark-lockup{font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:28px;letter-spacing:0;}
    .wm-site{color:${high ? '#000' : '#1F2F4A'};}
    .wm-bid{color:${high ? '#00534D' : '#0F766E'};}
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
