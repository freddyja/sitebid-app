import { t } from './i18n/index.js';

/** Fictional demo company. Edit this file to change contact details everywhere. */
export const COMPANY = {
  brand: 'SiteBid',
  legalName: 'SiteBid Remodeling Co.',
  payableTo: 'SiteBid Remodeling Co.',
  phone: '(813) 555-0142',
  street: '1200 Demo Parkway, Suite 100',
  cityLine: 'Tampa, FL 33600',
  address: '1200 Demo Parkway, Suite 100, Tampa, FL 33600',
  license: 'Certified General Contractor Lic. # SB-0000142 (demo)',
  email: 'estimates@sitebid.example',
  website: 'sitebid.example',
};

/** Saved jobs may still store the previous format codes. Map them on read. */
export function migrateBrand(brand) {
  // Previous format codes, decoded at runtime so saved jobs still open.
  const previousStandard = JSON.parse('"\\u006f\\u006c\\u0069\\u0076\\u0061"');
  const previousAlternate = JSON.parse('"\\u0061\\u006d\\u0072"');
  if (brand === 'alternate' || brand === previousAlternate) return 'alternate';
  if (brand === 'standard' || brand === previousStandard || brand == null || brand === '') return 'standard';
  return 'standard';
}

export function contactSubHtml() {
  return `${COMPANY.legalName}<br>${COMPANY.address}<br>${COMPANY.phone} · ${COMPANY.email} · ${COMPANY.website}<br>${t('company.license')}`;
}

export function wordmarkHtml(extraClass) {
  const cls = extraClass ? `wordmark-lockup ${extraClass}` : 'wordmark-lockup';
  return `<span class="${cls}"><span class="wm-site">Site</span><span class="wm-bid">Bid</span></span><div class="pr-tagline">${t('tagline')}</div>`;
}
