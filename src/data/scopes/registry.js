/** One module per scope. Import a new file here and name it in LANDING_SECTIONS. */
import * as kitchen from './kitchen.js';
import * as bathroom from './bathroom.js';
import * as closet from './closet.js';
import * as fireplace from './fireplace.js';
import * as flooring from './flooring.js';
import * as electrical from './electrical.js';
import * as plumbing from './plumbing.js';
import * as drywall from './drywall.js';
import * as hvac from './hvac.js';
import * as insulation from './insulation.js';
import * as painting from './painting.js';
import * as trim from './trim.js';
import * as windows from './windows.js';
import * as exteriordoors from './exteriordoors.js';
import * as siding from './siding.js';
import * as roofing from './roofing.js';
import * as gutters from './gutters.js';
import * as exteriorpaint from './exteriorpaint.js';
import * as decks from './decks.js';
import * as patios from './patios.js';
import * as porches from './porches.js';
import * as driveways from './driveways.js';
import * as fencing from './fencing.js';
import * as landscaping from './landscaping.js';
import * as pools from './pools.js';
import * as carports from './carports.js';
import * as bedroom from './bedroom.js';
import * as living from './living.js';
import * as dining from './dining.js';
import * as laundry from './laundry.js';
import * as office from './office.js';
import * as hallways from './hallways.js';
import * as entry from './entry.js';
import * as pantry from './pantry.js';
import * as garage from './garage.js';
import * as attic from './attic.js';
import * as basement from './basement.js';
import * as garageconversion from './garageconversion.js';
import * as addition from './addition.js';
import * as wholedemo from './wholedemo.js';
import * as design from './design.js';
import * as engineering from './engineering.js';
import * as changeorder from './changeorder.js';
import * as entcenter from './entcenter.js';
import * as drybar from './drybar.js';
import * as custom from './custom.js';

export const SCOPES = [
  kitchen, bathroom, closet, fireplace, flooring, electrical, plumbing, drywall, hvac, insulation, painting, trim, windows, exteriordoors, siding, roofing, gutters, exteriorpaint, decks, patios, porches, driveways, fencing, landscaping, pools, carports, bedroom, living, dining, laundry, office, hallways, entry, pantry, garage, attic, basement, garageconversion, addition, wholedemo, design, engineering, changeorder, entcenter, drybar, custom,
];

export const CATALOG = Object.fromEntries(SCOPES.map((scope) => [scope.tile.key, scope.catalog]));
export const WIZARDS = Object.fromEntries(SCOPES.map((scope) => [scope.tile.key, scope.wizard]));
export const PROJECT_TYPES = SCOPES.map((scope) => scope.tile);
export const REGISTERED_KEYS = new Set(PROJECT_TYPES.map((type) => type.key));

/** Tiles whose scope file is loaded. Unregistered names stay in the section list and do not render. */
export function loadedTypes(typeKeys, registered = REGISTERED_KEYS) {
  return typeKeys.filter((key) => registered.has(key));
}
