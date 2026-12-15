/** exteriordoors scope. Prices and the wizard come from the exterior research file. */
import { EXTERIOR_CATALOG, EXTERIOR_WIZARDS, EXTERIOR_PROJECT_TYPES } from './research/exterior-scopes-v001.js';

const sourceKey = 'extdoors';
const type = EXTERIOR_PROJECT_TYPES.find((item) => item.key === sourceKey);
export const tile = { key: 'exteriordoors', name: type.name, sub: type.sub, countable: false };
export const catalog = EXTERIOR_CATALOG[sourceKey];
export const wizard = EXTERIOR_WIZARDS[sourceKey];
