/** Quote math. Labor prices include a standard 10% commission. Materials pass through at cost. */

export const STD_COMMISSION = 10;
export const TARGET_PROFIT = 40;
export const TIER_MARKUP = 2.22;

export function getTierFor(it, qty) {
  if (!it.tiers) return null;
  for (const t of it.tiers) { if (qty <= t.max) return t; }
  return it.tiers[it.tiers.length - 1];
}

export function getEffectiveSub(inst, it, k, qty) {
  if (inst.subOverride && inst.subOverride[k] !== undefined) return inst.subOverride[k];
  if (it.bookSub !== undefined) return it.bookSub;
  if (it.tiers) { const t = getTierFor(it, qty || 0); return t ? t.sub : (it.sub || 0); }
  return it.sub || 0;
}

export function defaultPriceFor(it, qty) {
  if (it.bookCost !== undefined) return it.bookCost;
  if (it.tiers) { const t = getTierFor(it, qty || 0); return t ? Math.round(t.sub * TIER_MARKUP * 100) / 100 : (it.cost || 0); }
  return it.cost || 0;
}

export function defaultSubFor(it, qty) {
  if (it.bookSub !== undefined) return it.bookSub;
  if (it.tiers) { const t = getTierFor(it, qty || 0); return t ? t.sub : (it.sub || 0); }
  return it.sub || 0;
}

export function commissionPct(state) {
  const v = parseFloat(state.commissionPct);
  return isFinite(v) && v > 0 ? Math.min(v, 80) : 0;
}

export function commissionFactor(state) {
  const c = commissionPct(state);
  return c > STD_COMMISSION ? (1 - STD_COMMISSION / 100) / (1 - c / 100) : 1;
}

export function hasTargetProfit(state) {
  const v = parseFloat(state.profitPct);
  return state.profitPct !== undefined && state.profitPct !== null && isFinite(v);
}

export function targetProfit(state) {
  return hasTargetProfit(state) ? Math.min(70, Math.max(0, parseFloat(state.profitPct))) : TARGET_PROFIT;
}

export function marginFactor(state) {
  const f = parseFloat(state.priceFactor);
  return hasTargetProfit(state) && isFinite(f) && f > 0 ? f : 1;
}

export function grossFactor(state) {
  return commissionFactor(state) * marginFactor(state);
}

export function commissionRate(state) {
  return commissionPct(state) / 100;
}

export function getBasePrice(inst, it, k, qty) {
  if (inst.priceOverride && inst.priceOverride[k] !== undefined) return inst.priceOverride[k];
  if (it.bookCost !== undefined) return it.bookCost;
  if (it.tiers) { const t = getTierFor(it, qty || 0); return t ? Math.round(t.sub * TIER_MARKUP * 100) / 100 : (it.cost || 0); }
  return it.cost || 0;
}

export function getEffectivePrice(state, inst, it, k, qty) {
  const base = getBasePrice(inst, it, k, qty);
  return it.material ? base : Math.round(base * grossFactor(state) * 100) / 100;
}

export function customPrice(state, c) {
  return c.material ? (c.cost || 0) : Math.round((c.cost || 0) * grossFactor(state) * 100) / 100;
}

export function roomTotalFor(state, catalog, inst) {
  let labor = 0, material = 0, subCost = 0;
  const room = catalog[inst.baseType];
  if (!room) return { labor, material, subCost, grand: 0 };
  room.groups.forEach(g => {
    g.items.forEach(it => {
      const k = inst.instanceId + '::' + it.id;
      const qty = inst.qty[k] || 0;
      if (qty <= 0) return;
      const price = getEffectivePrice(state, inst, it, k, qty);
      const total = price * qty;
      if (it.material) material += total; else labor += total;
      if (!it.material) subCost += getEffectiveSub(inst, it, k, qty) * qty;
    });
  });
  (inst.custom || []).forEach((c, ci) => {
    const k = inst.instanceId + '::custom::' + ci;
    const qty = inst.qty[k] || 0;
    if (qty <= 0) return;
    const total = customPrice(state, c) * qty;
    if (c.material) material += total;
    else { labor += total; subCost += (parseFloat(c.sub) || 0) * qty; }
  });
  return { labor, material, subCost, grand: labor + material };
}

export function computeDiscountAmount(state, subtotal) {
  const d = state.discount || { type: 'percent', value: 0 };
  const v = parseFloat(d.value) || 0;
  if (v <= 0) return 0;
  const amt = d.type === 'percent' ? subtotal * (v / 100) : v;
  return Math.max(0, Math.min(subtotal, amt));
}

export function laborProfitPct(state, T) {
  return T.labor > 0 ? (T.labor - T.subCost - T.commission) / T.labor * 100 : 0;
}

export function solvePriceFactor(state, catalog, p) {
  const saveP = state.profitPct, saveF = state.priceFactor;
  state.profitPct = null; state.priceFactor = null;
  let L0 = 0, S = 0;
  state.projectRooms.forEach(inst => {
    const t = roomTotalFor(state, catalog, inst);
    L0 += t.labor / commissionFactor(state);
    S += t.subCost;
  });
  state.profitPct = saveP; state.priceFactor = saveF;
  const room = 1 - commissionRate(state) - p / 100;
  if (L0 <= 0 || S <= 0 || room <= 0.02) return null;
  return S / (L0 * room) / commissionFactor(state);
}

export function projectTotals(state, catalog) {
  let labor = 0, material = 0, subCost = 0;
  const perRoom = {};
  state.projectRooms.forEach(inst => {
    const t = roomTotalFor(state, catalog, inst);
    perRoom[inst.instanceId] = t;
    labor += t.labor; material += t.material; subCost += t.subCost;
  });
  const subtotal = labor + material;
  const discountAmount = computeDiscountAmount(state, subtotal);
  const grand = subtotal - discountAmount;
  const tax = computeTax(state, { material, grand });
  const amountDue = Math.round((grand + tax) * 100) / 100;
  const commission = labor * commissionRate(state);
  const profit = labor - subCost - commission - discountAmount;
  return { labor, material, subCost, subtotal, discountAmount, grand, tax, amountDue, commission, profit, perRoom };
}

/** Sales tax. Rate 0 or mode "none" adds nothing, so grand stays the pre-tax total. */
export function computeTax(state, totals) {
  const rate = Math.max(0, parseFloat(state && state.taxRate) || 0);
  const mode = (state && state.taxMode) || 'materials';
  if (!rate || mode === 'none') return 0;
  const base = mode === 'all' ? totals.grand : totals.material;
  return Math.round(Math.max(0, base) * (rate / 100) * 100) / 100;
}

export function formatUsd(n) {
  n = Math.round(((+n || 0) + Number.EPSILON) * 100) / 100;
  const neg = n < 0;
  const a = Math.abs(n);
  return (neg ? '-' : '') + '$' + a.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(a) ? 0 : 2, maximumFractionDigits: 2 });
}

export function signedPct(f) {
  const v = Math.round((f - 1) * 1000) / 10;
  return (v > 0 ? '+' : '') + v;
}

export function grossPctLabel(state) {
  return Math.round((grossFactor(state) - 1) * 1000) / 10;
}
