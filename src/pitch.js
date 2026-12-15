/**
 * v014: trade-first pitch. Pure data, no DOM, so it is tested directly.
 * Every selected line (quantity above zero) in every room is placed in exactly one trade.
 * Only client prices and client-visible notes are read: no sub costs, margins or internal notes.
 * Quotes stay unsigned: nothing here reads or writes signatures.
 */
import * as P from './pricing.js';
import { TRADES, tradeForSectionLine, inferCategoryFromName } from './trades.js';

export { TRADES };

function catalogGroupOfItem(catalog, id){
  for(const key of Object.keys(catalog)){ for(const g of catalog[key].groups){ if(g.items.some((it)=> it.id===id)) return g.name; } }
  return null;
}
function customGroupName(room, c){
  return (c.group && room.groups.some((g)=> g.name===c.group)) ? c.group : room.groups[0].name;
}

/** Custom lines: saved category, then the price-list section it came from, then the section it sits in, then the name guess. */
export function tradeForCustomLine(catalog, inst, c){
  if(c.cat && TRADES.includes(c.cat)) return c.cat;
  const room = catalog[inst.baseType] || { groups: [] };
  if(c.fromList){ const g = catalogGroupOfItem(catalog, c.fromList); if(g) return tradeForSectionLine(g, c.name, room.title); }
  if(!room.customOnly && room.groups.length) return tradeForSectionLine(customGroupName(room, c), c.name, room.title);
  const guess = inferCategoryFromName(c.name);
  return TRADES.includes(guess) ? guess : tradeForSectionLine('', c.name, '');
}

/** Trade of one price-list item in a room (used by Client view for the note prompt). */
export function tradeForItem(catalog, inst, itemId){
  const room = catalog[inst.baseType]; if(!room) return 'Other';
  for(const g of room.groups){ const it = g.items.find((x)=> x.id===itemId); if(it) return tradeForSectionLine(g.name, it.name, room.title); }
  return 'Other';
}

/** Every selected line, in room order then section order, with its trade, client price and client-visible note. */
export function pitchLines(state, catalog){
  const out = [];
  (state.projectRooms || []).forEach((inst)=>{
    const room = catalog[inst.baseType]; if(!room) return;
    const qtyOf = (k)=> (inst.qty && inst.qty[k]) || 0;
    const notes = inst.itemNotes || {};
    room.groups.forEach((g)=> g.items.forEach((it)=>{
      const k = inst.instanceId + '::' + it.id, qty = qtyOf(k);
      if(!(qty > 0)) return;
      const price = P.getEffectivePrice(state, inst, it, k, qty);
      out.push({ key: k, instanceId: inst.instanceId, room: inst.label, name: it.name, custom: false, material: !!it.material,
        unit: it.unit, qty, price, total: price * qty, note: notes[k] || '', trade: tradeForSectionLine(g.name, it.name, room.title) });
    }));
    (inst.custom || []).forEach((c, ci)=>{
      const k = inst.instanceId + '::custom::' + ci, qty = qtyOf(k);
      if(!(qty > 0)) return;
      const price = P.customPrice(state, c);
      out.push({ key: k, instanceId: inst.instanceId, room: inst.label, name: c.name, custom: true, material: !!c.material,
        unit: c.unit || 'unit(s)', qty, price, total: price * qty, note: notes[k] || '', trade: tradeForCustomLine(catalog, inst, c) });
    });
  });
  return out;
}

/** Trades with selected work, in budget-list order, with a problem count and subtotal. Trades with no selected lines are left out. */
export function buildPitch(state, catalog){
  const lines = pitchLines(state, catalog);
  const trades = TRADES.map((trade)=>{
    const ls = lines.filter((l)=> l.trade === trade);
    return { trade, lines: ls, count: ls.length, subtotal: ls.reduce((s, l)=> s + l.total, 0) };
  }).filter((t)=> t.count > 0);
  return { trades, lines, total: lines.reduce((s, l)=> s + l.total, 0) };
}

/** Write or clear the client-visible note of one line. Blank notes are removed. */
export function setLineNote(inst, key, text){
  if(!inst.itemNotes) inst.itemNotes = {};
  const v = String(text == null ? '' : text).trim();
  if(v) inst.itemNotes[key] = v; else delete inst.itemNotes[key];
  return v;
}
