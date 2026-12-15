/** Exterior permit lines already include the permit. Do not also auto-add the kitchen blanket fees. */

export const EXTERIOR_PERMIT_IDS = [
  'win-permit', 'edr-permit', 'sid-permit', 'rf-permit', 'dk-permit',
  'pt-permit', 'pr-permit', 'dv-permit', 'ls-irr-permit',
];

const BLANKET_IDS = ['k-permit-fees', 'k-haul-disposal'];

function hasExteriorPermit(rooms) {
  return rooms.some((room) => Object.entries(room.qty || {}).some(([key, qty]) => {
    if (!(qty > 0)) return false;
    return EXTERIOR_PERMIT_IDS.some((id) => key.endsWith('::' + id));
  }));
}

/** Removes kitchen permit and haul quantities that the wizard added, once an exterior permit is on the job. */
export function dropBlanketFees(state) {
  const rooms = state && state.projectRooms;
  if (!rooms || !hasExteriorPermit(rooms)) return state;
  for (const room of rooms) {
    if (room.baseType !== 'kitchen') continue;
    const applied = room.wizardApplied || {};
    for (const id of BLANKET_IDS) {
      if (!applied[id]) continue;
      const key = room.instanceId + '::' + id;
      const next = (room.qty[key] || 0) - applied[id];
      if (next > 0) room.qty[key] = next;
      else delete room.qty[key];
      delete applied[id];
    }
  }
  return state;
}
