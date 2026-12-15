/** plumbing scope. The first group is the existing price list, unchanged. Later groups come from the interior research file. */
import { INTERIOR_CATALOG, INTERIOR_WIZARDS } from './research/interior-scopes-v001.js';

const research = INTERIOR_CATALOG.plumbing;
const kept = [
      {id:"p-softener", name:"Water softener — install (incl. required electrical & outlet)", unit:"unit(s)", cost:1500, sub:675},
      {id:"p-softener-material", name:"Water Softener — Material Allowance", unit:"unit(s)", cost:1500, sub:1500, material: true},
      {id:"p-tank", name:"Hot water heater TANK (20–80 gal) — install (incl. removal/disposal)", unit:"unit(s)", cost:2500, sub:1125},
      {id:"p-tank-material", name:"Hot Water Heater Tank — Material Allowance", unit:"unit(s)", cost:1500, sub:1500, material: true},
      {id:"p-tankless", name:"Hot water heater TANKLESS — install (no condos)", unit:"unit(s)", cost:2500, sub:1125},
      {id:"p-tankless-material", name:"Hot Water Heater Tankless — Material Allowance", unit:"unit(s)", cost:3000, sub:3000, material: true},
      {id:"p-wire-hardwire", name:"Additional wiring — hardwire to panel (wire & piping, GFCI)", unit:"unit(s)", cost:548.89, sub:247},
      {id:"p-wire-220", name:"Additional wiring — dedicated 220 line to panel", unit:"unit(s)", cost:1500, sub:675},
];
export const tile = { key: 'plumbing', name: 'Plumbing', sub: 'Whole-home upgrades', countable: false };
export const catalog = {
  label: 'Plumbing',
  title: 'Plumbing Upgrades',
  sub: 'Whole-home plumbing add-ons',
  priceNote: null,
  groups: [
    { name: 'Plumbing Upgrades', items: kept },
    ...research.groups.slice(1),
  ],
};
export const wizard = INTERIOR_WIZARDS.plumbing;
