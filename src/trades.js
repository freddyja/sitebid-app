/**
 * v014: trades for the trade-first pitch.
 * categoryForGroup and inferCategoryFromName are the v013 budget mappings, moved here unchanged
 * so the pitch and the project budget place lines the same way.
 */

export const PAYMENT_CATEGORIES = [
  'Design & Permitting','Demo & Prep','Framing & Structural','Concrete',
  'Plumbing','Electrical','HVAC','Drywall','Cabinetry & Countertops',
  'Tile & Flooring','Painting & Finishes','Materials / Allowances','Other',
];

/** Trades in the order the pitch shows them: the budget list. */
export const TRADES = ['Design & Permitting','Demo & Prep','Framing & Structural','Drywall','Concrete','Plumbing','Electrical','HVAC','Cabinetry & Countertops','Tile & Flooring','Painting & Finishes','Other'];

const GROUP_RULES = [[/permit|design|engineer/i,'Design & Permitting'],[/demo|prep/i,'Demo & Prep'],[/framing|structural/i,'Framing & Structural'],
  [/concrete|trench/i,'Concrete'],[/plumb|tub|shower|steam/i,'Plumbing'],[/electric/i,'Electrical'],[/hvac|mechanical/i,'HVAC'],
  [/drywall/i,'Drywall'],[/cabinet|countertop|vanity|closet/i,'Cabinetry & Countertops'],[/tile|floor|backsplash/i,'Tile & Flooring'],
  [/paint|finish|trim|close/i,'Painting & Finishes']];

/** v013 budget mapping of a price-list section to a category (unchanged). */
export function categoryForGroup(groupName){
  const g = String(groupName||'');
  const exact = PAYMENT_CATEGORIES.find(c=> c.toLowerCase()===g.toLowerCase()); if(exact) return exact;
  const hit = GROUP_RULES.find(r=> r[0].test(g)); return hit ? hit[1] : 'Other';
}

const NAME_RULES = [[/permit|design|drawing|engineer/i,'Design & Permitting'],[/demo|remov|haul|protection|tear/i,'Demo & Prep'],
  [/drywall|sheetrock|patch/i,'Drywall'],[/fram|wall|header|soffit|door/i,'Framing & Structural'],[/concrete|trench/i,'Concrete'],
  [/plumb|sink|faucet|ice maker|water|drain|gas line|toilet/i,'Plumbing'],[/electric|outlet|circuit|wiring|wire|switch|light|sconce|led|low voltage|tv box|220/i,'Electrical'],
  [/hvac|duct|vent/i,'HVAC'],[/cabinet|countertop|shel|vanity|closet|hardware|drawer|door fronts|box/i,'Cabinetry & Countertops'],
  [/tile|floor|lvp|backsplash|grout/i,'Tile & Flooring'],[/paint|stain|trim|baseboard|crown|caulk|finish|clean/i,'Painting & Finishes']];

/** v013 budget guess of a category from a line name (unchanged). */
export function inferCategoryFromName(name){
  const n = String(name||'');
  const hit = NAME_RULES.find(r=> r[0].test(n)); return hit ? hit[1] : 'Other';
}

/* Pitch only: extra trade words, used only after the v013 guesses return Other (A/C register, panel, repipe...). */
const EXTRA_RULES = [[/\ba\/c\b|air handler|register|thermostat|mini-?split|furnace|condenser|heat pump|air condition|ductless|ductwork|ventilation/i,'HVAC'],
  [/panel|breaker|gfci?\b|fan|smoke detector|meter|power|lighting/i,'Electrical'],
  [/repipe|valve|shut-?off|sewer|water heater|pipe|fixture|shower|tub|gas/i,'Plumbing'],
  [/insulation|beam|joist|stud/i,'Framing & Structural'],
  [/paver|slab|footing|driveway/i,'Concrete']];
function extraGuess(name){ const n = String(name||''); const hit = EXTRA_RULES.find(r=> r[0].test(n)); return hit ? hit[1] : 'Other'; }

function asTrade(c){ return TRADES.includes(c) ? c : 'Other'; }

/**
 * A mixed section holds work from more than one trade: its name names two or more trades
 * ("Framing, Drywall, Mechanical & Doors"), or it is a catch-all close-out or accessories section.
 */
export function isMixedSection(groupName){
  const g = String(groupName||'');
  if(/accessor|close ?out|lighting, power/i.test(g)) return true;
  return new Set(GROUP_RULES.filter(r=> r[0].test(g)).map(r=> r[1])).size > 1;
}

/**
 * Trade of a price-list line. A single-trade section places the line by its section (the existing group mapping).
 * Mixed sections, and sections the mapping cannot place, use the existing name guess, then the pitch's extra
 * trade words, then the section itself, then the room title.
 */
export function tradeForSectionLine(groupName, itemName, roomTitle){
  const sec = asTrade(categoryForGroup(groupName));
  if(sec !== 'Other' && !isMixedSection(groupName)) return sec;
  const byName = asTrade(inferCategoryFromName(itemName));
  if(byName !== 'Other') return byName;
  const extra = extraGuess(itemName);
  if(extra !== 'Other') return extra;
  if(sec !== 'Other') return sec;
  for(const text of [groupName, roomTitle]){
    const a = asTrade(categoryForGroup(text)); if(a !== 'Other') return a;
    const b = asTrade(inferCategoryFromName(text)); if(b !== 'Other') return b;
    const c = extraGuess(text); if(c !== 'Other') return c;
  }
  return 'Other';
}

/** i18n key slug for a trade name: "Tile & Flooring" -> "tileFlooring". */
export function tradeSlug(trade){
  return String(trade).replace(/&/g, ' ').split(/[^A-Za-z]+/).filter(Boolean)
    .map((w, i)=> i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join('');
}
