/** electrical scope. The first group is the existing price list, unchanged. Later groups come from the interior research file. */
import { INTERIOR_CATALOG, INTERIOR_WIZARDS } from './research/interior-scopes-v001.js';

const research = INTERIOR_CATALOG.electrical;
const kept = [
      {id:"e-co-detector", name:"Carbon monoxide detector", unit:"unit(s)", cost:360, sub:162},
      {id:"e-smoke-detector", name:"Smoke detector (every sleeping room, outside sleep areas, each level)", unit:"unit(s)", cost:177.78, sub:80},
      {id:"e-surge-whole", name:"Whole home surge protection", unit:"unit(s)", cost:800, sub:360},
      {id:"e-surge-hvac", name:"HVAC surge protection", unit:"unit(s)", cost:351.11, sub:158},
      {id:"e-ev-hardwire", name:"EV charger — hardwire to panel (wire, piping, built-in GFCI)", unit:"per 5 LF", cost:548.89, sub:247},
      {id:"e-ev-220", name:"EV charger — dedicated 220 line (GFI breaker + heavy duty outlet)", unit:"per 10 LF", cost:448.89, sub:202},
      {id:"e-generator", name:"Generator inlet 50 amp — hardwire to panel (inlet + interlock kit)", unit:"per 5 LF", cost:548.89, sub:247},
];
export const tile = { key: 'electrical', name: 'Electrical', sub: 'Whole-home upgrades', countable: false };
export const catalog = {
  label: 'Electrical',
  title: 'Electrical Upgrades',
  sub: 'Whole-home electrical add-ons',
  priceNote: null,
  groups: [
    { name: 'Electrical Upgrades', items: kept },
    ...research.groups.slice(1),
  ],
};
export const wizard = INTERIOR_WIZARDS.electrical;
